import type { PostgresAdapter } from '@payloadcms/db-postgres'
import { sql } from '@payloadcms/db-postgres/drizzle'
import { check } from '@payloadcms/db-postgres/drizzle/pg-core'

/**
 * What no order may ever be, whatever our code does. The database itself refuses it, on the real site (by migration) and in
 * the tests (tables made from the configuration). Together with the unique columns these are the promises that hold when a
 * step has a fault. A rule lets an empty value pass, therefore `state` and `mode` are required.
 */
export const orderRules: PostgresAdapter['afterSchemaInit'][number] = ({ schema, extendTable }) => {
  extendTable({ table: schema.tables.orders, extraConfig: (t) => ({
    // A piece that exists once and is promised to somebody is locked; one that is free is not. A piece made to order has no lock.
    // A lock names the piece of its own row: any other would leave this one to the next buyer.
    holds: check('orders_live_holds_piece', sql`case when ${t.madeToOrder} is true then ${t.holdsPiece} is null
      else (${t.state} in ('awaiting','paid','sent','delivered','held','sold') and ${t.holdsPiece} is not null)
        or (${t.state} in ('expired','released') and ${t.holdsPiece} is null)
        or ${t.state} in ('cancelled','returned') end
      and coalesce(${t.holdsPiece} = case ${t.mode} when 'test' then 'test-' else '' end || ${t.piece}::text, true)`),
    // "Paid" cannot be written without a payment of exactly the right amount, a time and a number. An empty text is none of these.
    money: check('orders_money_has_payment', sql`${t.state} not in ('paid','making','sent','delivered','returned')
      or (trim(${t.paymentId}) <> '' and ${t.paidAt} is not null and trim(${t.number}) <> '' and ${t.amount} > 0 and ${t.paidAmount} = ${t.amount}) is true`),
    // A trial can never hold a real piece or take a real number, and the other way round.
    trial: check('orders_test_stays_test', sql`(${t.mode} = 'test' and coalesce(${t.holdsPiece}, 'test-') like 'test-%' and coalesce(${t.number}, 'TEST') like 'TEST%')
      or (${t.mode} = 'live' and coalesce(${t.holdsPiece}, '') not like 'test-%' and coalesce(${t.number}, '') not like 'TEST%')`),
  }) })
  return schema
}
