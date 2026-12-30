with settings as (
    select
        date '2018-07-01' as first_day,
        date '2018-08-26' as last_day,
        20 as capacity,
        100.00 as daily_budget,
        4.00 as fee,
        80.00 as fixed_loss,
        0.00 as value_share,
        0.50 as prevention
),
priced as (
    select
        f.order_id,
        f.approved_on,
        f.deadline_rank,
        f.transit_rank,
        f.risk_rank,
        f.risk,
        fixed_loss + value_share * f.merchandise_brl as loss_if_late,
        fee,
        prevention,
        case when fee = 0 then capacity
            else least(capacity, floor(daily_budget / fee))
        end as slots
    from delaydesk.fct_dispatch f
    cross join settings
    where approved_on between first_day and last_day
),
ranked as (
    select
        *,
        row_number() over (
            partition by approved_on order by risk * loss_if_late desc, order_id
        ) as value_rank
    from priced
),
rules(policy) as (
    values ('deadline'), ('risk'), ('transit'), ('value')
),
picks as (
    select policy, order_id, risk, loss_if_late, prevention, fee
    from ranked
    cross join rules
    where case policy
        when 'deadline' then deadline_rank <= slots
        when 'transit' then transit_rank <= slots
        when 'risk' then risk_rank <= slots
        when 'value' then value_rank <= slots and risk * loss_if_late * prevention > fee
    end
),
totals as (
    select
        policy,
        count(p.order_id) as fast_tracks,
        count(*) filter (where d.is_late) as recorded_delays,
        coalesce(sum(p.risk), 0) as forecast_delays,
        coalesce(sum(p.fee), 0) as spend,
        coalesce(sum(p.loss_if_late * p.prevention) filter (where d.is_late), 0) as recorded_benefit,
        coalesce(sum(p.risk * p.loss_if_late * p.prevention), 0) as forecast_benefit
    from rules
    left join picks p using (policy)
    left join delaydesk.stg_deliveries d using (order_id)
    group by policy
)
select
    policy,
    fast_tracks,
    recorded_delays,
    round(forecast_delays, 6) as forecast_delays,
    round(spend, 2) as spend_brl,
    round(recorded_benefit, 2) - spend as net_on_recorded_brl,
    round(forecast_benefit, 2) - spend as net_on_forecast_brl
from totals
order by policy;
