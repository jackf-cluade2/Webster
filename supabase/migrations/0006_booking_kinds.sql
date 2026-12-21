-- Bookings can be appointments, reservations (with a party size) or phone calls.
alter table public.bookings add column kind text not null default 'appointment' check (kind in ('appointment', 'reservation', 'call'));
alter table public.bookings add column party_size int check (party_size between 1 and 100);
