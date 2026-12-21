import type { CollectionConfig } from 'payload'
import {
  allowInventoryEvent,
  allowRoles,
  allowStaff,
  createInventoryEvent,
  denyFieldUpdate,
} from '@/backend/access/staff'

const adminOnly = allowRoles('administrator')
const inventoryManager = allowRoles('administrator', 'inventory', 'manager')
const salesManager = allowRoles('sales', 'manager')
const procurementManager = allowRoles('procurement', 'manager')
const managerOnly = allowRoles('administrator', 'manager')

export const Users: CollectionConfig = {
  slug: 'users',
  admin: { group: 'Access', useAsTitle: 'name' },
  auth: {
    useSessions: false,
  },
  access: {
    create: adminOnly,
    delete: adminOnly,
    read: ({ req }) =>
      req.user?.collection === 'users' && req.user.role === 'administrator'
        ? true
        : req.user?.collection === 'users'
          ? { id: { equals: req.user.id } }
          : false,
    update: adminOnly,
  },
  fields: [
    { name: 'name', type: 'text', required: true },
    {
      name: 'role',
      type: 'select',
      required: true,
      options: [
        { label: 'Administrator', value: 'administrator' },
        { label: 'Inventory staff', value: 'inventory' },
        { label: 'Sales staff', value: 'sales' },
        { label: 'Procurement staff', value: 'procurement' },
        { label: 'Manager / Owner', value: 'manager' },
        { label: 'Production / Warehouse staff', value: 'production' },
      ],
    },
    {
      name: 'status',
      type: 'select',
      required: true,
      defaultValue: 'active',
      options: ['active', 'suspended'],
    },
    {
      name: 'locationAccess',
      type: 'relationship',
      relationTo: 'locations',
      hasMany: true,
      admin: { description: 'Locations this staff member can access.' },
    },
  ],
}

export const AppSessions: CollectionConfig = {
  slug: 'app-sessions',
  admin: { hidden: true },
  access: { create: () => false, delete: () => false, read: () => false, update: () => false },
  fields: [
    { name: 'tokenHash', type: 'text', required: true, unique: true, index: true },
    { name: 'user', type: 'relationship', relationTo: 'users', required: true, index: true },
    { name: 'expiresAt', type: 'date', required: true, index: true },
  ],
}

export const Categories: CollectionConfig = {
  slug: 'categories',
  admin: { group: 'Catalog', useAsTitle: 'name' },
  access: {
    create: inventoryManager,
    delete: inventoryManager,
    read: allowStaff,
    update: inventoryManager,
  },
  fields: [
    { name: 'name', type: 'text', required: true, unique: true, index: true },
    { name: 'description', type: 'textarea' },
  ],
}

export const Products: CollectionConfig = {
  slug: 'products',
  admin: { group: 'Catalog', useAsTitle: 'name' },
  access: {
    create: inventoryManager,
    delete: managerOnly,
    read: allowStaff,
    update: inventoryManager,
  },
  hooks: {
    beforeDelete: [
      async ({ id, req }) => {
        const product = await req.payload.findByID({
          collection: 'products',
          id,
          overrideAccess: false,
          user: req.user,
        })
        if (product.active !== false) {
          throw new Error('Archive this product before deleting it permanently.')
        }
        const variants = await req.payload.count({
          collection: 'variants',
          overrideAccess: false,
          user: req.user,
          where: { product: { equals: id } },
        })
        if (variants.totalDocs > 0) {
          throw new Error('Remove unreferenced variants before deleting this product.')
        }
      },
    ],
  },
  fields: [
    { name: 'name', type: 'text', required: true, index: true },
    {
      name: 'category',
      type: 'relationship',
      relationTo: 'categories',
      required: true,
      index: true,
    },
    { name: 'description', type: 'textarea' },
    {
      name: 'images',
      type: 'upload',
      relationTo: 'media',
      hasMany: true,
      maxRows: 8,
      admin: { description: 'Product gallery images. The first image is used as the cover.' },
    },
    { name: 'styleCode', type: 'text', index: true },
    {
      name: 'season',
      type: 'select',
      options: ['Core', 'Spring / Summer', 'Fall / Winter', 'Holiday'],
      index: true,
    },
    { name: 'primarySupplier', type: 'relationship', relationTo: 'suppliers' },
    { name: 'active', type: 'checkbox', defaultValue: true },
  ],
}

export const Variants: CollectionConfig = {
  slug: 'variants',
  admin: {
    group: 'Catalog',
    useAsTitle: 'sku',
    defaultColumns: ['sku', 'product', 'size', 'color', 'quantityOnHand'],
  },
  access: {
    create: inventoryManager,
    delete: inventoryManager,
    read: allowStaff,
    update: inventoryManager,
  },
  fields: [
    { name: 'product', type: 'relationship', relationTo: 'products', required: true, index: true },
    { name: 'sku', type: 'text', required: true, unique: true, index: true },
    { name: 'size', type: 'text', required: true },
    { name: 'color', type: 'text', required: true },
    { name: 'price', type: 'number', required: true, min: 0 },
    { name: 'cost', type: 'number', required: true, min: 0 },
    { name: 'barcode', type: 'text', unique: true, index: true },
    { name: 'reservedQuantity', type: 'number', defaultValue: 0, min: 0 },
    { name: 'inboundQuantity', type: 'number', defaultValue: 0, min: 0 },
    {
      name: 'quantityOnHand',
      type: 'number',
      required: true,
      defaultValue: 0,
      min: 0,
      admin: { readOnly: true, description: 'Changed only by recorded stock events.' },
      access: { update: allowInventoryEvent },
    },
    { name: 'reorderPoint', type: 'number', required: true, defaultValue: 5, min: 0 },
    { name: 'safetyStock', type: 'number', required: true, defaultValue: 3, min: 0 },
  ],
}

export const InventoryTransactions: CollectionConfig = {
  slug: 'inventory-transactions',
  admin: {
    group: 'Inventory',
    useAsTitle: 'reference',
    defaultColumns: ['createdAt', 'variant', 'type', 'quantity', 'balanceAfter'],
  },
  access: {
    create: createInventoryEvent,
    delete: () => false,
    read: allowStaff,
    update: () => false,
  },
  fields: [
    { name: 'variant', type: 'relationship', relationTo: 'variants', required: true, index: true },
    {
      name: 'type',
      type: 'select',
      required: true,
      options: [
        'sale',
        'sale-cancellation',
        'return',
        'receipt',
        'adjustment',
        'transfer',
        'production',
        'material-allocation',
      ],
      index: true,
    },
    { name: 'quantity', type: 'number', required: true },
    { name: 'balanceAfter', type: 'number', required: true, min: 0 },
    { name: 'reference', type: 'text', required: true, index: true },
    { name: 'location', type: 'relationship', relationTo: 'locations' },
    { name: 'destinationLocation', type: 'relationship', relationTo: 'locations' },
    { name: 'reason', type: 'textarea' },
    { name: 'recordedBy', type: 'relationship', relationTo: 'users', required: true },
  ],
  timestamps: true,
}

export const Sales: CollectionConfig = {
  slug: 'sales',
  admin: { group: 'Sales', useAsTitle: 'orderReference' },
  access: { create: salesManager, delete: () => false, read: allowStaff, update: salesManager },
  fields: [
    { name: 'orderReference', type: 'text', required: true, unique: true, index: true },
    { name: 'channel', type: 'text', required: true },
    { name: 'soldAt', type: 'date', required: true, index: true },
    {
      name: 'status',
      type: 'select',
      required: true,
      defaultValue: 'completed',
      options: ['completed', 'partially-returned', 'returned', 'cancelled'],
      index: true,
    },
    { name: 'recordedBy', type: 'relationship', relationTo: 'users', required: true },
    { name: 'cancelledAt', type: 'date' },
  ],
  timestamps: true,
}

export const SaleItems: CollectionConfig = {
  slug: 'sale-items',
  admin: { group: 'Sales', useAsTitle: 'id' },
  access: { create: () => false, delete: () => false, read: allowStaff, update: () => false },
  fields: [
    { name: 'sale', type: 'relationship', relationTo: 'sales', required: true, index: true },
    { name: 'variant', type: 'relationship', relationTo: 'variants', required: true, index: true },
    { name: 'quantity', type: 'number', required: true, min: 1 },
    { name: 'unitPrice', type: 'number', required: true, min: 0 },
    { name: 'returnedQuantity', type: 'number', required: true, defaultValue: 0, min: 0 },
  ],
}

export const Suppliers: CollectionConfig = {
  slug: 'suppliers',
  admin: { group: 'Procurement', useAsTitle: 'name' },
  access: {
    create: procurementManager,
    delete: procurementManager,
    read: allowStaff,
    update: procurementManager,
  },
  fields: [
    { name: 'name', type: 'text', required: true, unique: true, index: true },
    { name: 'contactName', type: 'text', required: true },
    { name: 'email', type: 'email', required: true },
    { name: 'phone', type: 'text' },
    { name: 'address', type: 'textarea' },
    { name: 'leadTimeDays', type: 'number', required: true, min: 0 },
    { name: 'minimumOrderQuantity', type: 'number', min: 1, defaultValue: 1 },
  ],
}

export const SupplierVariants: CollectionConfig = {
  slug: 'supplier-variants',
  admin: { group: 'Procurement', useAsTitle: 'id' },
  access: {
    create: procurementManager,
    delete: procurementManager,
    read: allowStaff,
    update: procurementManager,
  },
  fields: [
    {
      name: 'supplier',
      type: 'relationship',
      relationTo: 'suppliers',
      required: true,
      index: true,
    },
    { name: 'variant', type: 'relationship', relationTo: 'variants', required: true, index: true },
    { name: 'unitCost', type: 'number', required: true, min: 0 },
    { name: 'preferred', type: 'checkbox', defaultValue: false },
  ],
}

export const PurchaseOrders: CollectionConfig = {
  slug: 'purchase-orders',
  admin: { group: 'Procurement', useAsTitle: 'poNumber' },
  access: {
    create: procurementManager,
    delete: () => false,
    read: allowStaff,
    update: procurementManager,
  },
  fields: [
    { name: 'poNumber', type: 'text', required: true, unique: true, index: true },
    {
      name: 'supplier',
      type: 'relationship',
      relationTo: 'suppliers',
      required: true,
      index: true,
    },
    {
      name: 'status',
      type: 'select',
      required: true,
      defaultValue: 'draft',
      options: [
        'draft',
        'pending-approval',
        'approved',
        'rejected',
        'ordered',
        'sent',
        'partially-received',
        'received',
      ],
      index: true,
    },
    { name: 'createdBy', type: 'relationship', relationTo: 'users', required: true },
    { name: 'submittedAt', type: 'date' },
    { name: 'approvedBy', type: 'relationship', relationTo: 'users' },
    { name: 'approvedAt', type: 'date' },
    { name: 'rejectedBy', type: 'relationship', relationTo: 'users' },
    { name: 'rejectedAt', type: 'date' },
    { name: 'rejectionReason', type: 'textarea' },
    { name: 'orderedBy', type: 'relationship', relationTo: 'users' },
    { name: 'orderedAt', type: 'date' },
    { name: 'expectedAt', type: 'date' },
    {
      name: 'landedCosts',
      type: 'group',
      fields: [
        { name: 'shipping', type: 'number', min: 0 },
        { name: 'tariffs', type: 'number', min: 0 },
        { name: 'customs', type: 'number', min: 0 },
        { name: 'handling', type: 'number', min: 0 },
        { name: 'confirmed', type: 'checkbox', defaultValue: false },
      ],
    },
  ],
  timestamps: true,
}

export const PurchaseOrderItems: CollectionConfig = {
  slug: 'purchase-order-items',
  admin: { group: 'Procurement', useAsTitle: 'id' },
  access: {
    create: procurementManager,
    delete: () => false,
    read: allowStaff,
    update: procurementManager,
  },
  fields: [
    {
      name: 'purchaseOrder',
      type: 'relationship',
      relationTo: 'purchase-orders',
      required: true,
      index: true,
    },
    { name: 'variant', type: 'relationship', relationTo: 'variants', required: true, index: true },
    { name: 'quantityOrdered', type: 'number', required: true, min: 1 },
    { name: 'unitCost', type: 'number', required: true, min: 0 },
    { name: 'estimatedLandedUnitCost', type: 'number', min: 0 },
    {
      name: 'quantityReceived',
      type: 'number',
      required: true,
      defaultValue: 0,
      min: 0,
      admin: { readOnly: true },
      access: { update: denyFieldUpdate },
    },
  ],
}

export const Receipts: CollectionConfig = {
  slug: 'receipts',
  admin: { group: 'Procurement', useAsTitle: 'receiptNumber' },
  access: { create: () => false, delete: () => false, read: allowStaff, update: () => false },
  fields: [
    { name: 'receiptNumber', type: 'text', required: true, unique: true, index: true },
    {
      name: 'purchaseOrder',
      type: 'relationship',
      relationTo: 'purchase-orders',
      required: true,
      index: true,
    },
    {
      name: 'purchaseOrderItem',
      type: 'relationship',
      relationTo: 'purchase-order-items',
      required: true,
      index: true,
    },
    { name: 'quantityReceived', type: 'number', required: true, min: 1 },
    { name: 'receivedAt', type: 'date', required: true, index: true },
    { name: 'receivedBy', type: 'relationship', relationTo: 'users', required: true },
    { name: 'notes', type: 'textarea' },
  ],
  timestamps: true,
}
