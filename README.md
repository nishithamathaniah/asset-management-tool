# Home Asset Manager — Father's House

A simple, offline-friendly tool to keep track of everything in the house: appliances, furniture, electronics, tools, valuables, and their maintenance.

## How to use

Open `index.html` in any modern browser (Chrome, Edge, Safari, Firefox). There's nothing to install and no server needed.
To use it from a phone, enable **GitHub Pages** for this repository (Settings → Pages → deploy from branch, root folder) and open the published link.

## Features

- **Dashboard**: total items, purchase cost, current value and maintenance spend. Value is broken down by room and by category.
- **Needs attention**: warranties expiring soon, items needing repair, items lent out, and services that are due or overdue.
- **Assets**: name, room, category, brand/model, serial number, quantity, purchase date and shop, cost, current value, warranty expiry, status, notes and a photo. You can search, filter and sort them.
- **Maintenance log**: what was done, when, by whom, the cost and the next service due date. Use the 🔧 button on any asset to log quickly.
- **Settings**: house name, currency (default ₹), warranty warning window, and your own list of rooms and categories.
- **Backup**: download a full JSON backup, restore it, export to CSV (Excel), or print an inventory report for insurance.

## Important: your data

Data is stored **only in the browser** you use (localStorage). It is not sent anywhere.
- Download a backup regularly (Settings & Backup → *Download full backup*).
- To move to another device or browser, download a backup there and restore it on the new one.
- Clearing browser data will erase it unless you have a backup.

Photos are shrunk automatically so they take less space, but browser storage is limited (about 5 MB). Hundreds of photos may fill it.
