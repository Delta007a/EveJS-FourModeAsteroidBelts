# Installed only in client memory for the current connection.
import hashlib
from collections import namedtuple


FINGERPRINTS = {
    'GetSolarsystemItems': '9b611e69091b86c6780b3eb3992fa36b5de69e4813b244c05525d98e15878fa6',
    'GetParent': 'b00ff9457f2322449b000e6d5e5f5c6b900cfb58946aa124d081de52e1b10d84',
    'GetItem': '5a09609d7416ea5655fb3e97867b642edfb64ed74c1485c495fbcb5817aa6e6f',
}
FIELDS = ('groupID', 'typeID', 'itemID', 'itemName', 'locationID', 'orbitID',
          'connector', 'x', 'y', 'z', 'celestialIndex', 'orbitIndex')
BeltRow = namedtuple('BeltRow', FIELDS)


def start(system_ids, context, expected_build):
    import __builtin__ as builtins
    key = '_evejs_fourmode_historical_belts'
    prior = getattr(builtins, key, None)
    if prior is not None:
        prior.OnDisconnect()
    boot = context.get('boot', getattr(builtins, 'boot', None))
    if int(getattr(boot, 'build', 0)) != expected_build:
        print('FOUR_MODE_BELTS:UNSUPPORTED_BUILD')
        return

    manager = context.get('sm') or getattr(builtins, 'sm', None)
    from eve.client.script.ui.shared.maps.mapSvc import MapSvc
    from utillib import KeyVal
    if manager is None:
        print('FOUR_MODE_BELTS:UNSUPPORTED_MAP')
        return
    originals = {}
    for name, expected in FINGERPRINTS.items():
        method = getattr(MapSvc, name, None)
        native = getattr(method, 'im_func', method)
        code = getattr(native, 'func_code', getattr(native, '__code__', None))
        if code is None or hashlib.sha256(code.co_code).hexdigest() != expected:
            print('FOUR_MODE_BELTS:UNSUPPORTED_MAP:%s' % name)
            return
        originals[name] = native
    systems = frozenset(system_ids)

    class Connection(object):
        active = True
        requesting = False
        cached_system_id = None
        cached_belts = ()
        logged_lookup_error = False

        def OnDisconnect(self, *args):
            self.active = False
            self.cached_belts = ()
            for name, wrapper in wrappers.items():
                current = getattr(MapSvc, name, None)
                if getattr(current, 'im_func', current) is wrapper:
                    setattr(MapSvc, name, originals[name])
            try:
                manager.UnregisterForNotifyEvent(self, 'OnDisconnect')
            except Exception:
                pass
            if getattr(builtins, key, None) is self:
                delattr(builtins, key)

    connection = Connection()

    def active_system_id():
        if not connection.active:
            return
        session = getattr(builtins, 'session', None) or context.get('session')
        system_id = getattr(session, 'solarsystemid2', None)
        return system_id if system_id in systems else None

    def log_lookup_error(error):
        if not connection.logged_lookup_error:
            connection.logged_lookup_error = True
            print('FOUR_MODE_BELTS:MAP_LOOKUP_FAILED:%s' % type(error).__name__)

    def read_belts(system_id):
        if connection.cached_system_id == system_id:
            return connection.cached_belts
        if connection.requesting:
            return ()
        connection.requesting = True
        try:
            rows = manager.RemoteSvc('map').GetSolarsystemItems(system_id)
            if active_system_id() != system_id:
                return ()
            connection.cached_belts = tuple(
                BeltRow(*(getattr(row, field) for field in FIELDS))
                for row in rows if row.groupID == 9 and row.typeID == 15 and row.locationID == system_id
            )
            connection.cached_system_id = system_id
            return connection.cached_belts
        except Exception as error:
            log_lookup_error(error)
            return ()
        finally:
            connection.requesting = False

    def find_belt(item_id):
        system_id = active_system_id()
        if system_id is not None:
            for belt in read_belts(system_id):
                if belt.itemID == item_id:
                    return belt

    def get_items(service, solarsystemID, *args, **kwargs):
        local = originals['GetSolarsystemItems'](service, solarsystemID, *args, **kwargs)
        system_id = active_system_id()
        if system_id is None or solarsystemID != system_id:
            return local
        try:
            if any(row.groupID == 9 for row in local):
                return local
            for belt in read_belts(system_id):
                local.InsertNew(list(belt))
        except Exception as error:
            log_lookup_error(error)
        return local

    # Context and selected-item menus look up the map entry again by ID.
    # Stock lookups use the local FSD tables, which omit the restored belts.
    def get_parent(service, itemID):
        try:
            return originals['GetParent'](service, itemID)
        except KeyError:
            belt = find_belt(itemID)
            if belt is None:
                raise
            return belt.locationID

    def get_item(service, itemID, *args, **kwargs):
        try:
            return originals['GetItem'](service, itemID, *args, **kwargs)
        except KeyError:
            belt = find_belt(itemID)
            if belt is None:
                raise
            return KeyVal(itemID=belt.itemID, locationID=belt.locationID,
                          itemName=belt.itemName, typeID=belt.typeID,
                          x=belt.x, y=belt.y, z=belt.z)

    wrappers = {'GetSolarsystemItems': get_items, 'GetParent': get_parent, 'GetItem': get_item}
    try:
        for name, wrapper in wrappers.items():
            setattr(MapSvc, name, wrapper)
        manager.RegisterForNotifyEvent(connection, 'OnDisconnect')
        setattr(builtins, key, connection)
    except Exception:
        connection.OnDisconnect()
        raise
    print('FOUR_MODE_BELTS:READY')
