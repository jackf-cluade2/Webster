-- Bookings can be appointments, reservations (with a party size) or phone calls.
alter table public.bookings add column kind text not null default 'appointment' check (kind in ('appointment', 'reservation', 'call'));
alter table public.bookings add column party_size int check (party_size between 1 and 100);

-- Reservations can take several bookings at the same time (capacity per service), so the one-per-start-time rule goes.
-- The booking API recounts after each insert instead.
drop index if exists public.bookings_no_double;

-- Store orders: pickup or delivery.
-- store_settings: { pickup, delivery, delivery_fee_cents, delivery_country, pickup_note, delivery_note }
alter table public.sites add column store_settings jsonb not null default '{}';
alter table public.orders add column fulfillment text check (fulfillment in ('pickup', 'delivery'));
alter table public.orders add column delivery_address text not null default '';
alter table public.orders add column customer_phone text not null default '';
