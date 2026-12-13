import {sqliteTable,text} from 'drizzle-orm/sqlite-core'
export const records=sqliteTable('records',{id:text('id').primaryKey(),shop:text('shop').notNull(),kind:text('kind').notNull(),data:text('data').notNull()})
