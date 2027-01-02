-- Payments and invoices are tax records and outlive the account that made them. When a
-- user deletes their account the rows stay, with user_id cleared; an invoice keeps the
-- buyer's details as they were on the day it was issued.
alter table payments alter column user_id drop not null;
alter table payments drop constraint payments_user_id_fkey;
alter table payments add constraint payments_user_id_fkey foreign key (user_id) references users (id) on delete set null;

alter table invoices alter column user_id drop not null;
alter table invoices drop constraint invoices_user_id_fkey;
alter table invoices add constraint invoices_user_id_fkey foreign key (user_id) references users (id) on delete set null;
