with segments as (
    select
        segment_type,
        segment,
        count(*) over (partition by segment_type) as group_count,
        sum(orders) as orders,
        sum(late_orders) as late,
        sum(expected_late) as forecast,
        sum(days_late) as days_late,
        sum(case when approved_on < date '2018-08-01' then orders else 0 end) as jul_orders,
        sum(case when approved_on < date '2018-08-01' then late_orders else 0 end) as jul_late,
        sum(case when approved_on >= date '2018-08-01' then orders else 0 end) as aug_orders,
        sum(case when approved_on >= date '2018-08-01' then late_orders else 0 end) as aug_late
    from delaydesk.mart_segment_daily
    group by segment_type, segment
)

select *
from segments
where orders >= %s
order by segment_type collate "C", late desc, orders desc, segment collate "C";
