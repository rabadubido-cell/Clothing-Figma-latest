import type { CollectionConfig } from 'payload'
import { allowRoles, allowStaff } from '@/backend/access/staff'

const inventoryProduction = allowRoles('inventory', 'production', 'manager')

export const Locations: CollectionConfig = {
  slug: 'locations',
  admin: {
    group: 'Inventory',
    useAsTitle: 'name',
    defaultColumns: ['code', 'name', 'type', 'status'],
  },
  access: {
    create: inventoryProduction,
    delete: () => false,
    read: allowStaff,
    update: inventoryProduction,
  },
  fields: [
    { name: 'code', type: 'text', required: true, unique: true, index: true },
    { name: 'name', type: 'text', required: true, index: true },
    {
      name: 'type',
      type: 'select',
      required: true,
      options: ['warehouse', 'studio', '3pl', 'returns-processing'],
      index: true,
    },
    { name: 'address', type: 'textarea' },
    { name: 'contactName', type: 'text' },
    {
      name: 'status',
      type: 'select',
      required: true,
      defaultValue: 'active',
      options: ['active', 'limited', 'inactive'],
    },
  ],
}

export const LocationInventory: CollectionConfig = {
  slug: 'location-inventory',
  admin: {
    group: 'Inventory',
    useAsTitle: 'id',
    defaultColumns: ['variant', 'location', 'onHand', 'reserved', 'inbound'],
  },
  access: {
    create: inventoryProduction,
    delete: () => false,
    read: allowStaff,
    update: inventoryProduction,
  },
  fields: [
    { name: 'variant', type: 'relationship', relationTo: 'variants', required: true, index: true },
    {
      name: 'location',
      type: 'relationship',
      relationTo: 'locations',
      required: true,
      index: true,
    },
    { name: 'onHand', type: 'number', required: true, min: 0 },
    { name: 'reserved', type: 'number', required: true, defaultValue: 0, min: 0 },
    { name: 'inbound', type: 'number', required: true, defaultValue: 0, min: 0 },
    { name: 'reorderPoint', type: 'number', min: 0 },
    { name: 'updatedReason', type: 'text' },
  ],
}

export const StockTransfers: CollectionConfig = {
  slug: 'stock-transfers',
  admin: { group: 'Inventory', useAsTitle: 'transferNumber' },
  access: {
    create: inventoryProduction,
    delete: () => false,
    read: allowStaff,
    update: inventoryProduction,
  },
  fields: [
    { name: 'transferNumber', type: 'text', required: true, unique: true, index: true },
    { name: 'source', type: 'relationship', relationTo: 'locations', required: true, index: true },
    {
      name: 'destination',
      type: 'relationship',
      relationTo: 'locations',
      required: true,
      index: true,
    },
    {
      name: 'status',
      type: 'select',
      required: true,
      defaultValue: 'draft',
      options: ['draft', 'ready', 'in-transit', 'received', 'cancelled'],
      index: true,
    },
    {
      name: 'items',
      type: 'array',
      required: true,
      minRows: 1,
      fields: [
        { name: 'variant', type: 'relationship', relationTo: 'variants', required: true },
        { name: 'quantity', type: 'number', required: true, min: 1 },
      ],
    },
    { name: 'createdBy', type: 'relationship', relationTo: 'users', required: true },
    { name: 'shippedAt', type: 'date' },
    { name: 'receivedAt', type: 'date' },
  ],
  timestamps: true,
}

export const Materials: CollectionConfig = {
  slug: 'materials',
  admin: { group: 'Materials & Production', useAsTitle: 'name' },
  access: {
    create: inventoryProduction,
    delete: () => false,
    read: allowStaff,
    update: inventoryProduction,
  },
  fields: [
    { name: 'code', type: 'text', required: true, unique: true, index: true },
    { name: 'name', type: 'text', required: true, index: true },
    {
      name: 'type',
      type: 'select',
      required: true,
      options: ['fabric', 'trim', 'packaging', 'other'],
    },
    {
      name: 'unitOfMeasure',
      type: 'select',
      required: true,
      options: ['meter', 'yard', 'piece', 'roll', 'kilogram'],
    },
    { name: 'onHand', type: 'number', required: true, min: 0 },
    { name: 'reserved', type: 'number', required: true, defaultValue: 0, min: 0 },
    { name: 'reorderPoint', type: 'number', required: true, min: 0 },
    { name: 'supplier', type: 'relationship', relationTo: 'suppliers' },
  ],
}

export const WorkOrders: CollectionConfig = {
  slug: 'work-orders',
  admin: { group: 'Materials & Production', useAsTitle: 'workOrderNumber' },
  access: {
    create: inventoryProduction,
    delete: () => false,
    read: allowStaff,
    update: inventoryProduction,
  },
  fields: [
    { name: 'workOrderNumber', type: 'text', required: true, unique: true, index: true },
    { name: 'product', type: 'relationship', relationTo: 'products', required: true, index: true },
    { name: 'location', type: 'relationship', relationTo: 'locations', required: true },
    { name: 'quantity', type: 'number', required: true, min: 1 },
    {
      name: 'stage',
      type: 'select',
      required: true,
      defaultValue: 'planned',
      options: ['planned', 'cutting', 'sewing', 'finishing', 'ready-to-receive', 'received'],
      index: true,
    },
    { name: 'expectedCompletion', type: 'date', required: true },
    {
      name: 'materialAllocations',
      type: 'array',
      fields: [
        { name: 'material', type: 'relationship', relationTo: 'materials', required: true },
        { name: 'requiredQuantity', type: 'number', required: true, min: 0 },
        { name: 'allocatedQuantity', type: 'number', required: true, min: 0 },
      ],
    },
  ],
  timestamps: true,
}

export const Integrations: CollectionConfig = {
  slug: 'integrations',
  admin: { group: 'System', useAsTitle: 'name' },
  access: {
    create: allowRoles('administrator'),
    delete: () => false,
    read: allowStaff,
    update: allowRoles('administrator'),
  },
  fields: [
    { name: 'name', type: 'text', required: true, unique: true, index: true },
    {
      name: 'category',
      type: 'select',
      required: true,
      options: ['e-commerce', 'wholesale', 'accounting', 'crm'],
    },
    {
      name: 'status',
      type: 'select',
      required: true,
      options: ['not-connected', 'connected-demo', 'syncing-demo', 'needs-attention'],
    },
    { name: 'lastDemoSyncAt', type: 'date' },
    { name: 'lastDemoResult', type: 'text' },
    { name: 'demoError', type: 'textarea' },
    {
      name: 'prototypeOnly',
      type: 'checkbox',
      required: true,
      defaultValue: true,
      admin: {
        readOnly: true,
        description: 'Visual prototype state only. No external API is connected.',
      },
    },
  ],
}
