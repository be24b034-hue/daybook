# Daybook design system

Daybook is laid out as a printed diary. Light uses paper #F4F1EA and ink #1B1A17. Dark starts from ink #15140F with paper-white text. Red pencil marks the current date, task completion and the streak. Newsreader gives dates and headings a printed character. IBM Plex Mono carries counts, calendar numerals and times. Inter serves the controls.

A Windows window puts navigation and a mini month calendar in a 220 px rail. The center is the diary page, with large day numerals, a dotted paper grid, ruled task rows, a mounted photo and a small epigraph. The right page is a full-bleed photograph with the day’s quote. It hides below 1100 px and can be turned off. On phone, it becomes a short Today banner and navigation sits in a plain bottom bar.

Progress is a monthly contact sheet with photo viewing, comparison and timelapse. Insights reads like a reference page with mono totals and ink charts. Settings uses small serif section names and ink toggles. The title bar, startup, tray, native quick add and SQLite belong to the Windows wrapper.

Motion follows actions. A pencil check draws, completed tasks settle into Done, date digits turn, active navigation shifts an underline and palette selection follows the keyboard. Hover and press movement is small. The only continuous movement is the requested slow artwork pan. Reduced-motion preferences disable hover tracking and ambient pan. Optional task sound starts off.

The journal model remains shared. On Windows, the SQLite plugin stores journal JSON and local photo and artwork data in SQLite. On Android, Dexie persists the journal and photo blobs in IndexedDB. ZIP backups are portable between both targets.

