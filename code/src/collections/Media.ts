import type { Access, CollectionConfig } from 'payload'

import { createFolderField, createTagField } from 'payload'
import { isStaff } from '@/backend/access/staff'

const payloadAdmin: Access = ({ req }) => req.user?.collection === 'admins'
const createProductMedia: Access = ({ req }) =>
  req.user?.collection === 'admins' ||
  (isStaff(req.user) &&
    ['administrator', 'inventory', 'manager'].includes(req.user.role) &&
    req.context.productImageEvent === true)

export const Media: CollectionConfig = {
  slug: 'media',
  access: {
    create: createProductMedia,
    delete: payloadAdmin,
    read: () => true,
    update: payloadAdmin,
  },
  fields: [
    {
      name: 'alt',
      type: 'text',
      required: true,
    },
    createFolderField({ relationTo: 'folders' }),
    createTagField({ relationTo: 'tags' }),
  ],
  upload: {
    mimeTypes: ['image/*'],
    modifyResponseHeaders: ({ headers }) => {
      headers.set('Cache-Control', 'public, max-age=3600, s-maxage=3600')
      return headers
    },
  },
}
