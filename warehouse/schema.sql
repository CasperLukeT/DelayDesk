create schema if not exists delaydesk_raw;

create table if not exists delaydesk_raw.approvals (
    order_id text collate "C" primary key check (order_id ~ '^[0-9A-F]{8}$'),
    seller_id text not null check (seller_id ~ '^[0-9A-F]{8}$'),
    approved_on date not null,
    origin text not null check (origin ~ '^[A-Z]{2}$'),
    destination text not null check (destination ~ '^[A-Z]{2}$'),
    category text not null,
    merchandise_brl numeric(12, 2) not null check (merchandise_brl >= 0),
    promise_days integer not null check (promise_days >= 0),
    distance_km integer check (distance_km >= 0),
    risk numeric(7, 6) not null check (risk between 0 and 1)
);

alter table delaydesk_raw.approvals
    add column if not exists transit numeric(16, 8) check (transit > 0);

create table if not exists delaydesk_raw.outcomes (
    order_id text collate "C" primary key references delaydesk_raw.approvals,
    days_from_promise integer not null
);
