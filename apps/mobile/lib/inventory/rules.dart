/// The stock rules the phone needs (phase 6 design 5.2, 5.3, 5.6): who is on a run, who is shown a
/// stock alert, and which bag an order comes from. Pure: no database, no clock, no network.
///
/// The server's services/api/src/inventory/rules.ts holds the same [outingOver], [outingUnderway]
/// and [alertVisibleTo], with the stock rules only the server runs, and
/// packages/contract/test-vectors/stock-rules.json pins both. [pickLocation] is the phone's alone,
/// and the same file pins it.
library;

/// How long an outing's window runs from its service date's UTC midnight, unless it ends sooner
/// (TM-37).
const outingWindowHours = 36;

/// A stock alert's kind. [code] is the wire value.
enum StockAlertKind {
  negative('negative'),
  belowMinimum('below_minimum');

  const StockAlertKind(this.code);
  final String code;
}

/// Where an alert is read: the portal, or a phone (a push asks as a phone).
enum AlertSurface { portal, phone }

/// What [alertVisibleTo] gives a reader: held until their run is over, or hidden for good. The names
/// are the wire values.
enum AlertShown { shown, held, hidden }

final _serviceDate = RegExp(r'^(\d{4})-(\d{2})-(\d{2})$');

/// A service date's UTC midnight, whatever zone the phone is in: teams have no time zone yet (TM-37).
DateTime _midnightOf(String serviceDate) {
  final parts = _serviceDate.firstMatch(serviceDate);
  // A date read wrong would hold a run open, or close it, for good: refused, never guessed at.
  if (parts == null) throw ArgumentError.value(serviceDate, 'serviceDate', 'not a service date');
  return DateTime.utc(int.parse(parts[1]!), int.parse(parts[2]!), int.parse(parts[3]!));
}

/// Whether an outing is over at [at]: ended then or before, or 36 hours past its service date's UTC
/// midnight. Read with now for who is on a run.
bool outingOver({required String serviceDate, required DateTime? endedAt, required DateTime at}) {
  if (endedAt != null && !endedAt.isAfter(at)) return true;
  return !at.isBefore(_midnightOf(serviceDate).add(const Duration(hours: outingWindowHours)));
}

/// Whether an outing is under way at [at]: its window has begun and it is not over. In US zones a
/// run's evening is already inside the next day's window, so two can be under way at once.
bool outingUnderway({required String serviceDate, required DateTime? endedAt, required DateTime at}) =>
    !at.isBefore(_midnightOf(serviceDate)) && !outingOver(serviceDate: serviceDate, endedAt: endedAt, at: at);

/// Who is shown a stock alert, and when (5.6): "the field user sees no alert during the run" (PRD
/// main 126). A below-minimum alert whose minimum no longer holds ([minimumHolds] false: minimums
/// off, the bag no longer carrying the item, its current minimum not above its balance) is hidden
/// everywhere; a negative one does not read it. The portal shows an alert to inventory.view; a phone
/// and a push to whoever holds inventory.manage and to the lead of the alert's outing (PL-27).
/// Anyone on an outing under way, its lead included, is held until it is over (BM-86, BM-87).
AlertShown alertVisibleTo({
  required AlertSurface surface,
  required bool hasInventoryView,
  required bool hasInventoryManage,
  required bool leadsAlertOuting,
  required bool onOutingUnderway,
  required StockAlertKind kind,
  required bool minimumHolds,
}) {
  if (kind == StockAlertKind.belowMinimum && !minimumHolds) return AlertShown.hidden;
  final told = switch (surface) {
    AlertSurface.portal => hasInventoryView,
    AlertSurface.phone => hasInventoryManage || leadsAlertOuting,
  };
  if (!told) return AlertShown.hidden;
  return onOutingUnderway ? AlertShown.held : AlertShown.shown;
}

/// A bag the person carries today, as the field bundle lists it: whether each item it lists is in
/// it, never how many (BM-85).
typedef CarriedBag = ({String id, List<({String itemId, bool inStock})> items});

/// The bag an order comes from (5.1): of [bags], in the order the phone looks in them (the chosen
/// outing's, then the person's own), the first where the item is in stock; else the first that
/// lists it; else the first bag. With no bag today, team stock. Staff change it on the line's bag
/// chip.
String pickLocation({required String itemId, required List<CarriedBag> bags, required String teamStockId}) {
  for (final bag in bags) {
    if (bag.items.any((line) => line.itemId == itemId && line.inStock)) return bag.id;
  }
  for (final bag in bags) {
    if (bag.items.any((line) => line.itemId == itemId)) return bag.id;
  }
  return bags.isEmpty ? teamStockId : bags.first.id;
}
