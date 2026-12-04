path = 'src/types/inventory.ts'
with open(path, 'r', encoding='utf-8') as f:
    content = f.read()

old = '''
  {
    id: "fac-knoah-mari",
    code: "KM",
    name: "Knoah Mari",
    shortName: "Knoah Mari",
    fullName: "Knoah Mari Café & Events",
    description: "Heritage café, espresso bar, artisan baking & event venue",
    badgeClass:
      "text-emerald-800 bg-emerald-50 border-emerald-200 dark:text-emerald-300 dark:bg-emerald-950/60 dark:border-emerald-800",
    logo: "/logos/knoah-mari.png",
    accent: "#3e8b94",
    accentStrong: "#2f6e76",
    accentSoft: "#e6f4f1",
    accentInk: "#24545a",
  },
  {
    id: "fac-red-goose",
    code: "RG",
    name: "Red Goose",
    shortName: "Red Goose",
    fullName: "Red Goose Resto & Café",
    description:
      "Restaurant dining floor, commercial grill, bar & cold storage",
    badgeClass:
      "text-rose-800 bg-rose-50 border-rose-200 dark:text-rose-300 dark:bg-rose-950/60 dark:border-rose-800",
    logo: "/logos/red-goose.png",
    accent: "#e02b2b",
    accentStrong: "#b91c1c",
    accentSoft: "#fef2f2",
    accentInk: "#991b1b",
  },
'''

new = '''
  {
    id: "fac-red-goose",
    code: "RG",
    name: "Red Goose",
    shortName: "Red Goose",
    fullName: "Red Goose Resto & Café",
    description:
      "Restaurant dining floor, commercial grill, bar & cold storage",
    badgeClass:
      "text-rose-800 bg-rose-50 border-rose-200 dark:text-rose-300 dark:bg-rose-950/60 dark:border-rose-800",
    logo: "/logos/red-goose.png",
    accent: "#e02b2b",
    accentStrong: "#b91c1c",
    accentSoft: "#fef2f2",
    accentInk: "#991b1b",
  },
  {
    id: "fac-knoah-mari",
    code: "KM",
    name: "Knoah Mari",
    shortName: "Knoah Mari",
    fullName: "Knoah Mari Café & Events",
    description: "Heritage café, espresso bar, artisan baking & event venue",
    badgeClass:
      "text-emerald-800 bg-emerald-50 border-emerald-200 dark:text-emerald-300 dark:bg-emerald-950/60 dark:border-emerald-800",
    logo: "/logos/knoah-mari.png",
    accent: "#3e8b94",
    accentStrong: "#2f6e76",
    accentSoft: "#e6f4f1",
    accentInk: "#24545a",
  },
'''

if old in content:
    content = content.replace(old, new)
    with open(path, 'w', encoding='utf-8') as f:
        f.write(content)
    print('SUCCESS: Swapped Knoah Mari and Red Goose')
else:
    print('PATTERN NOT FOUND')
