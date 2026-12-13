export const PERMISSIONS = {
  'dashboard.view': 'Хяналтын самбар харах',
  'orders.view': 'Захиалга харах',
  'orders.create': 'Захиалга үүсгэх',
  'orders.update': 'Захиалга засах',
  'orders.confirm': 'Захиалга баталгаажуулах',
  'orders.cancel': 'Захиалга цуцлах',
  'orders.export': 'Захиалга татаж авах',
  'orders.assign': 'Ажилтан хуваарилах',
  'orders.print': 'Баримт хэвлэх',
  'payments.view': 'Төлбөр харах',
  'payments.confirm': 'Төлбөр баталгаажуулах',
  'payments.refund': 'Буцаалт хийх',
  'payments.export': 'Төлбөр татаж авах',
  'products.view': 'Бараа харах',
  'products.create': 'Бараа нэмэх',
  'products.update': 'Бараа засах',
  'products.delete': 'Бараа архивлах',
  'products.import': 'Бараа импортлох',
  'products.export': 'Бараа татаж авах',
  'inventory.view': 'Агуулах харах',
  'inventory.manage': 'Агуулах удирдах',
  'inventory.adjust': 'Үлдэгдэл залруулах',
  'customers.view': 'Харилцагч харах',
  'customers.manage': 'Харилцагч удирдах',
  'customers.export': 'Харилцагч татаж авах',
  'delivery.view': 'Өөрт оноосон хүргэлт харах',
  'delivery.manage': 'Хүргэлтийн тохиргоо',
  'delivery.assign': 'Хүргэгч оноох',
  'staff.view': 'Ажилтнууд харах',
  'staff.create': 'Ажилтан нэмэх',
  'staff.update': 'Ажилтан засах',
  'staff.delete': 'Ажилтан хасах',
  'roles.view': 'Эрх харах',
  'roles.manage': 'Эрх удирдах',
  'analytics.view': 'Тайлан харах',
  'reports.export': 'Тайлан татаж авах',
  'settings.manage': 'Дэлгүүрийн тохиргоо',
  'billing.manage': 'Үйлчилгээний багц удирдах',
  'logs.view': 'Үйлдлийн түүх харах',
} as const

export type Permission = keyof typeof PERMISSIONS
export const ALL = Object.keys(PERMISSIONS) as Permission[]

const without = (...x: Permission[]) => ALL.filter((p) => !x.includes(p))

export const DEFAULT_ROLES: { key: string; name: string; perms: Permission[] }[] = [
  { key: 'STORE_OWNER', name: 'Эзэмшигч', perms: ALL },
  { key: 'STORE_ADMIN', name: 'Дэлгүүрийн админ', perms: without('billing.manage') },
  {
    key: 'MANAGER', name: 'Менежер',
    perms: without('billing.manage', 'settings.manage', 'roles.manage', 'staff.create', 'staff.update', 'staff.delete'),
  },
  {
    key: 'EMPLOYEE', name: 'Ажилтан',
    perms: ['dashboard.view', 'orders.view', 'orders.create', 'orders.update', 'orders.confirm', 'orders.print',
      'payments.view', 'products.view', 'inventory.view', 'customers.view'],
  },
  { key: 'DELIVERY_STAFF', name: 'Хүргэлтийн ажилтан', perms: ['delivery.view'] },
]
