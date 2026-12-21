import { removeProductImage, uploadProductImage } from '@/backend/operations/product-images'

export async function POST(request: Request) {
  return uploadProductImage(request)
}

export async function DELETE(request: Request) {
  return removeProductImage(request)
}
