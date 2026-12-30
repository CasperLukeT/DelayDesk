select
    to_char(approved_on, 'YYYY-MM') as approval_month,
    sum(eligible) as orders,
    sum(late_orders) as late_orders,
    sum(slots_used) as slots_used,
    sum(flagged_by_transit) as flagged_by_transit,
    sum(flagged_by_risk) as flagged_by_risk,
    sum(flagged_by_deadline) as flagged_by_deadline
from delaydesk.mart_daily_policy
where capacity = 20
group by approval_month
order by approval_month;
