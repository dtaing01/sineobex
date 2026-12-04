# Design 5.2: a bag movement's outing is the outing holding the bag whose window holds the time,
# window = service date's UTC midnight to +36 h unless ended; "the latest if two do".
from datetime import datetime, timedelta, timezone, date
from zoneinfo import ZoneInfo
def window(d): s = datetime(d.year, d.month, d.day, tzinfo=timezone.utc); return s, s + timedelta(hours=36)
outings = {'Nov 27 run (today)': date(2026, 11, 27), 'Nov 28 run (tomorrow)': date(2026, 11, 28)}
for zone in ['America/Detroit', 'America/Chicago', 'America/Los_Angeles']:
    for hh in (15, 18, 20):
        local = datetime(2026, 11, 27, hh, 0, tzinfo=ZoneInfo(zone))
        t = local.astimezone(timezone.utc)
        holding = [n for n, d in outings.items() if window(d)[0] <= t < window(d)[1]]
        latest = max(holding, key=lambda n: outings[n]) if holding else None
        print(f'{zone:20} order at {hh}:00 local Nov 27 ({t:%H:%M}Z) -> windows {holding} -> chosen: {latest}')
