# Simple automatization for building an addon

import sys
import os
import shutil

class Const:
    ANKI = 0
    ZIP = 1
    CLEAR = 3


# AnkiWeb ids of the published add-ons, used only to point at the live store
# copy in messages - this script never installs into or modifies it.
ADDON_IDS = {
    'schedule-priority': '580930132',
    'words-shuffler': '1190756458',
    'anki-markdown': '1259478414',
    'fill-the-blanks': '1933645497',
}

IGNORE_PATTERNS = ('tests', 'doc', '*_test*', '__pycache__')


def _anki_addons_dir() -> str:
    """Anki's add-ons folder for the current platform.
    Set the ANKI_ADDONS_DIR environment variable to override it."""
    override = os.environ.get('ANKI_ADDONS_DIR')
    if override:
        return override

    home = os.path.expanduser('~')
    if sys.platform.startswith('darwin'):
        return os.path.join(home, 'Library', 'Application Support', 'Anki2', 'addons21')
    if sys.platform.startswith('win'):
        appdata = os.environ.get('APPDATA') or os.path.join(home, 'AppData', 'Roaming')
        return os.path.join(appdata, 'Anki2', 'addons21')

    xdg_data = os.environ.get('XDG_DATA_HOME') or os.path.join(home, '.local', 'share')
    return os.path.join(xdg_data, 'Anki2', 'addons21')


def _legacy_dir(addon: str, addons_dir: str) -> str:
    return os.path.join(addons_dir, addon.replace('-', '_'))


def _install_dir(addon: str, addons_dir: str) -> str:
    addon_id = ADDON_IDS.get(addon)
    if addon_id:
        return os.path.join(addons_dir, addon_id)
    return _legacy_dir(addon, addons_dir)


if __name__ == '__main__':
    addonIndex = None
    mode = None
    target = None

    acceptedArgs = ('-source', '-dist', '-dev', '-clear')
    existingAddons = ('schedule-priority', 'words-shuffler', 'anki-markdown', 'fill-the-blanks')

    print('====================== Building Anki Addon =====================')

    for index, value in enumerate(sys.argv):
        if value not in acceptedArgs:
            continue

        if value == acceptedArgs[0]:  # source
            if (index + 1) > len(sys.argv) - 1:
                raise IOError('Incorrect parameters. After "-source" there must be a value ')
            addonIndex = int(sys.argv[index + 1])
        elif value == acceptedArgs[1]:
            mode = Const.ZIP  # dist
            target = '/dist'
        elif value == acceptedArgs[2]:
            if mode:
                print('Already set to dist mode. Ignoring -dev')
            else:
                mode = Const.ANKI
                target = _anki_addons_dir()
        elif value == acceptedArgs[3]:  # clear
            mode = Const.CLEAR
            target = _anki_addons_dir()

    # -----------------------------------------------------------

    if not addonIndex:
        print('Choose an addon to be processed ===============================')
        for index, name in enumerate(existingAddons):
            print('{} - {}'.format(index + 1, name))
        print('-' * 60)
        addonIndex = int(input('> '))
        if not addonIndex or addonIndex > len(existingAddons):
            raise IOError('It was not possible to determine a valid addon as input')

    addon = existingAddons[addonIndex - 1]

    if not target:
        raise IOError('No mode was informed. Choose either -dev or -dist')
    # -----------------------------------------------------------

    currentDir = os.path.dirname(os.path.realpath(__file__))

    if mode == Const.ZIP:
        if os.path.exists('dist'):
            print('Cleaning dist directory')
            shutil.rmtree('dist/')
        print('Copying files')
        shutil.copytree(currentDir + '/' + addon.replace('_', '-'), './dist',
                        ignore=shutil.ignore_patterns(*IGNORE_PATTERNS))
        print('Creating binary')
        shutil.make_archive('dist/' + addon, format='zip', root_dir='dist/src')

    # copies to anki's addon folder as a DEV copy, side by side with the
    # live (store) copy, so the two can be toggled in Anki's add-on manager
    elif mode == Const.ANKI:
        dest = _legacy_dir(addon, target)
        preserved_meta = None
        if os.path.isdir(dest):
            meta_path = os.path.join(dest, 'meta.json')
            if os.path.isfile(meta_path):
                with open(meta_path, 'rb') as meta_file:
                    preserved_meta = meta_file.read()
            print('Removing old dev files: {}'.format(dest))
            shutil.rmtree(dest)

        print('Copying files to anki directory')
        shutil.copytree(os.path.join(currentDir, addon, 'src'), dest,
                        ignore=shutil.ignore_patterns(*IGNORE_PATTERNS))

        if preserved_meta is not None:
            with open(os.path.join(dest, 'meta.json'), 'wb') as meta_file:
                meta_file.write(preserved_meta)
            print('Preserved dev meta.json (enabled/disabled state kept)')
        else:
            dev_name = addon.replace('-', ' ').title() + ' (DEV)'
            # starts disabled: the live copy stays active until the user
            # deliberately switches the two in Anki's add-on manager
            with open(os.path.join(dest, 'meta.json'), 'w') as meta_file:
                meta_file.write('{"name": "%s", "disabled": true}' % dev_name)
            print('Created default meta.json: {} (disabled)'.format(dev_name))

        live_dir = _install_dir(addon, target)
        if os.path.normpath(live_dir) != os.path.normpath(dest) and os.path.isdir(live_dir):
            print('Live (store) copy, left untouched: {}'.format(live_dir))
            print('NOTE: keep exactly one of the two enabled - toggle in Tools > Add-ons')

        print('Dev copy installed at: {}'.format(dest))

    # Deletes the dev copy from anki addons (never touches the live one)
    elif mode == Const.CLEAR:
        dest = _legacy_dir(addon, target)
        removed = False
        if os.path.isdir(dest):
            print('Removing dev files: {}'.format(dest))
            shutil.rmtree(dest)
            removed = True
        old_single_file = os.path.join(target, addon + '.py')
        if os.path.isfile(old_single_file):
            os.remove(old_single_file)
            removed = True
        if not removed:
            print('Dev copy was not found at: {}'.format(dest))
