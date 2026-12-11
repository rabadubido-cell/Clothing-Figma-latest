import { getCurrentUser } from '@/backend/auth/session'
import { BusinessRuleError } from '@/domain/inventory/rules'
import { sql } from '@/lib/db'
import { createSupabaseAdminClient } from '@/lib/supabase'

const bucketName = 'product-images'
const maxImages = 5
const maxFileSize = 5 * 1024 * 1024
const imageExtensions: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/avif': 'avif',
  'image/png': 'png',
}

async function validateImage(file: File) {
  if (file.size === 0) return 'Choose image files that are not empty.'
  if (file.size > maxFileSize) return 'Each photo must be 5 MB or smaller.'
  if (!imageExtensions[file.type]) return 'Use JPEG, AVIF, or PNG photos.'

  const bytes = new Uint8Array(await file.slice(0, 64).arrayBuffer())
  const brandAt = (offset: number) => String.fromCharCode(...bytes.slice(offset, offset + 4))
  const isJpeg = bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff
  const isPng =
    bytes.length >= 8 &&
    [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((value, index) => bytes[index] === value)
  const isAvif =
    bytes.length >= 16 &&
    brandAt(4) === 'ftyp' &&
    [
      brandAt(8),
      ...Array.from({ length: Math.floor((bytes.length - 16) / 4) }, (_, index) =>
        brandAt(16 + index * 4),
      ),
    ].some((brand) => brand === 'avif' || brand === 'avis')

  const validContent =
    (file.type === 'image/jpeg' && isJpeg) ||
    (file.type === 'image/avif' && isAvif) ||
    (file.type === 'image/png' && isPng)

  return validContent ? null : 'The selected file is not a valid JPEG, AVIF, or PNG image.'
}

function isAllowedStaffRole(role: string) {
  return ['administrator', 'inventory', 'manager'].includes(role)
}

async function getStorageClient() {
  try {
    return createSupabaseAdminClient()
  } catch (error) {
    console.error('Variant photo storage initialization failed:', error)
    throw new Error('Product photo storage is unavailable. Try again later.')
  }
}

export async function POST(request: Request) {
  const user = await getCurrentUser()
  if (!user) return Response.json({ error: 'Sign in to manage variant photos.' }, { status: 401 })
  if (!isAllowedStaffRole(user.role)) {
    return Response.json({ error: 'Your role cannot manage variant photos.' }, { status: 403 })
  }

  let formData: FormData
  try {
    formData = await request.formData()
  } catch {
    return Response.json({ error: 'Choose variant photos and try again.' }, { status: 400 })
  }

  const variantIdText = formData.get('variantId')
  if (typeof variantIdText !== 'string' || !/^[1-9]\d*$/.test(variantIdText)) {
    return Response.json({ error: 'Choose a valid variant.' }, { status: 400 })
  }
  const variantId = Number(variantIdText)
  if (!Number.isSafeInteger(variantId)) {
    return Response.json({ error: 'Choose a valid variant.' }, { status: 400 })
  }

  const entries = formData.getAll('images')
  if (entries.length < 1 || entries.length > maxImages) {
    return Response.json({ error: 'Choose between one and five photos.' }, { status: 400 })
  }
  const files: File[] = []
  for (const entry of entries) {
    if (!(entry instanceof File)) {
      return Response.json({ error: 'Choose image files and try again.' }, { status: 400 })
    }
    files.push(entry)
  }
  const replaceGallery = formData.get('replaceGallery') === 'true'

  for (const file of files) {
    const error = await validateImage(file)
    if (error) return Response.json({ error }, { status: 400 })
  }

  let storage: ReturnType<typeof createSupabaseAdminClient>
  try {
    storage = await getStorageClient()
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : 'Product photo storage is unavailable.' },
      { status: 500 },
    )
  }

  const uploadedPaths: string[] = []
  let previousPaths: string[] = []
  let savedImages: { id: string; url: string; altText: string; sortOrder: number }[]

  // Upload before opening the transaction: a Storage write takes seconds, and
  // holding a locked row plus a pooled connection for that long exhausts the
  // pool under concurrent editors. The lock below still serializes the 5-photo
  // limit check, and uploaded files are removed if the DB write fails.
  try {
    for (const file of files) {
      const storagePath = `${variantId}/${crypto.randomUUID()}.${imageExtensions[file.type]}`
      const { error: uploadError } = await storage.storage
        .from(bucketName)
        .upload(storagePath, file, {
          cacheControl: '31536000',
          contentType: file.type,
          upsert: false,
        })
      if (uploadError) throw uploadError
      uploadedPaths.push(storagePath)
    }

    savedImages = await sql.begin(async (tx) => {
      const variants = await tx<
        {
          variant_id: number
          product_id: number
          sku: string
          color: string
          size: string
          product_name: string
        }[]
      >`
        select v.variant_id, v.product_id, v.sku, v.color, v.size, p.product_name
        from public.product_variants v
        join public.products p on p.product_id = v.product_id
        where v.variant_id = ${variantId}
        for update of v
      `
      const variant = variants[0]
      if (!variant) throw new BusinessRuleError('That variant was not found.')

      const existingImages = await tx<{ storage_path: string; sort_order: number }[]>`
        select storage_path, sort_order
        from public.product_images
        where variant_id = ${variantId}
        order by sort_order, product_image_id
        for update
      `
      if (!replaceGallery && existingImages.length + uploadedPaths.length > maxImages) {
        throw new BusinessRuleError(
          `This variant already has ${existingImages.length} of five photos. Select fewer new photos or replace the current gallery.`,
        )
      }

      previousPaths = replaceGallery ? existingImages.map((image) => image.storage_path) : []
      const firstOrder = replaceGallery
        ? 0
        : existingImages.length
          ? Math.max(...existingImages.map((image) => image.sort_order)) + 1
          : 0
      const newImages = uploadedPaths.map((path, index) => ({
        path,
        url: storage.storage.from(bucketName).getPublicUrl(path).data.publicUrl,
        altText:
          `${variant.product_name} ${variant.color} size ${variant.size} photo ${firstOrder + index + 1}`.slice(
            0,
            180,
          ),
        sortOrder: firstOrder + index,
      }))

      if (replaceGallery) {
        await tx`delete from public.product_images where variant_id = ${variantId}`
      }

      const saved: { id: string; url: string; altText: string; sortOrder: number }[] = []
      for (const image of newImages) {
        const rows = await tx<{ product_image_id: number }[]>`
          insert into public.product_images (
            product_id, variant_id, storage_path, alt_text, sort_order
          ) values (
            ${variant.product_id}, ${variantId}, ${image.path}, ${image.altText}, ${image.sortOrder}
          )
          returning product_image_id
        `
        saved.push({
          id: String(rows[0].product_image_id),
          url: image.url,
          altText: image.altText,
          sortOrder: image.sortOrder,
        })
      }
      return saved
    })
  } catch (error) {
    if (uploadedPaths.length) {
      try {
        const { error: cleanupError } = await storage.storage.from(bucketName).remove(uploadedPaths)
        if (cleanupError)
          console.error('Failed to clean up uncommitted variant photos:', cleanupError)
      } catch (cleanupError) {
        console.error('Failed to clean up uncommitted variant photos:', cleanupError)
      }
    }
    if (error instanceof BusinessRuleError) {
      return Response.json({ error: error.message }, { status: 400 })
    }
    console.error('Saving variant photos failed:', error)
    return Response.json(
      { error: 'Unable to save variant photos. Check storage and try again.' },
      { status: 500 },
    )
  }

  let warning: string | undefined
  if (previousPaths.length) {
    try {
      const { error } = await storage.storage.from(bucketName).remove(previousPaths)
      if (error) throw error
    } catch (cleanupError) {
      console.error('Replacing variant photos left unreferenced storage files:', cleanupError)
      warning = 'The new gallery is saved, but old photo files could not be removed from storage.'
    }
  }

  return Response.json({ ok: true, result: { images: savedImages, warning } })
}

export async function DELETE(request: Request) {
  const user = await getCurrentUser()
  if (!user) return Response.json({ error: 'Sign in to manage variant photos.' }, { status: 401 })
  if (!isAllowedStaffRole(user.role)) {
    return Response.json({ error: 'Your role cannot manage variant photos.' }, { status: 403 })
  }

  let body: { imageId?: unknown; variantId?: unknown } | null
  try {
    body = (await request.json()) as typeof body
  } catch {
    return Response.json({ error: 'Choose a variant photo and try again.' }, { status: 400 })
  }
  if (
    !body ||
    typeof body.variantId !== 'string' ||
    !/^[1-9]\d*$/.test(body.variantId) ||
    typeof body.imageId !== 'string' ||
    !/^[1-9]\d*$/.test(body.imageId)
  ) {
    return Response.json({ error: 'Choose a valid variant photo.' }, { status: 400 })
  }
  const variantId = Number(body.variantId)
  const imageId = Number(body.imageId)
  if (!Number.isSafeInteger(variantId) || !Number.isSafeInteger(imageId)) {
    return Response.json({ error: 'Choose a valid variant photo.' }, { status: 400 })
  }

  let storage: ReturnType<typeof createSupabaseAdminClient>
  try {
    storage = await getStorageClient()
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : 'Product photo storage is unavailable.' },
      { status: 500 },
    )
  }

  try {
    const storagePath = await sql.begin(async (tx) => {
      const variants = await tx<{ variant_id: number }[]>`
        select variant_id
        from public.product_variants
        where variant_id = ${variantId}
        for update
      `
      if (!variants.length) throw new BusinessRuleError('That variant was not found.')
      const images = await tx<{ storage_path: string }[]>`
        select storage_path
        from public.product_images
        where variant_id = ${variantId} and product_image_id = ${imageId}
        for update
      `
      if (!images.length) throw new BusinessRuleError('That photo was not found for this variant.')
      await tx`
        delete from public.product_images
        where variant_id = ${variantId} and product_image_id = ${imageId}
      `
      return images[0].storage_path
    })

    let warning: string | undefined
    try {
      const { error } = await storage.storage.from(bucketName).remove([storagePath])
      if (error) throw error
    } catch (cleanupError) {
      console.error('Removing variant photo left an unreferenced storage file:', cleanupError)
      warning = 'The photo record was removed, but its storage file could not be deleted.'
    }

    return Response.json({ ok: true, result: { warning } })
  } catch (error) {
    if (error instanceof BusinessRuleError) {
      return Response.json({ error: error.message }, { status: 400 })
    }
    console.error('Removing variant photo failed:', error)
    return Response.json(
      { error: 'Unable to remove the variant photo. Try again.' },
      { status: 500 },
    )
  }
}
