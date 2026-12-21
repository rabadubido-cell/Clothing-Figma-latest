import path from 'path'
import { buildFigmaConfig } from '@payloadcms/figma'
import { mcpPlugin } from '@payloadcms/plugin-mcp'
import { en as adminLanguage } from '@payloadcms/translations/languages/en'
import { fileURLToPath } from 'url'
import { Admins } from './collections/Admins'
import { Media } from './collections/Media'
import { Folders } from './collections/Folders'
import { Tags } from './collections/Tags'
import {
  Categories,
  AppSessions,
  InventoryTransactions,
  Products,
  PurchaseOrderItems,
  PurchaseOrders,
  Receipts,
  SaleItems,
  Sales,
  Suppliers,
  SupplierVariants,
  Users,
  Variants,
} from './collections/Operations'
import {
  Integrations,
  LocationInventory,
  Locations,
  Materials,
  StockTransfers,
  WorkOrders,
} from './collections/ExtendedOperations'

const filename = fileURLToPath(import.meta.url)
const dirname = path.dirname(filename)

export default buildFigmaConfig({
  admin: {
    user: Admins.slug,
    constrainWidth: true,
    dashboard: {
      widgets: [],
      defaultLayout: [
        { widgetSlug: 'activity', width: 'full' },
        { widgetSlug: 'collections', width: 'full' },
      ],
    },
    importMap: {
      baseDir: path.resolve(dirname),
    },
  },
  i18n: {
    fallbackLanguage: 'en',
    supportedLanguages: { en: adminLanguage },
  },
  collections: [
    Admins,
    Users,
    AppSessions,
    Media,
    Folders,
    Tags,
    Locations,
    LocationInventory,
    StockTransfers,
    Materials,
    WorkOrders,
    Integrations,
    Categories,
    Products,
    Variants,
    InventoryTransactions,
    Sales,
    SaleItems,
    Suppliers,
    SupplierVariants,
    PurchaseOrders,
    PurchaseOrderItems,
    Receipts,
  ],
  typescript: {
    outputFile: path.resolve(dirname, 'payload-types.ts'),
  },
  localization: {
    locales: [{ code: 'en', label: 'English' }],
    fallback: true,
    defaultLocale: 'en',
  },
  plugins: [mcpPlugin({})],
  figma: {},
})
