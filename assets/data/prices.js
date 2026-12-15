/* ISG lab planner - product catalogue.
   --------------------------------------------------------------------------
   GENERATED FILE - do not hand-edit amounts here.
   Product data lives in gen/catalog.py; whether prices appear at all is
   decided by gen/config.py (SHOW_PRICES).

   IMPORTANT / مهم:
   While prices are unapproved this file carries NO amounts. The planner works
   (layout, 3D view, item list, printable layout) and every money column shows
   a note instead of a figure. When management approves the price list, put the
   real values in gen/catalog.py, set SHOW_PRICES = True, rebuild, and publish.
   ========================================================================== */

window.ISG_CATALOG = {
  "meta": {
    "placeholder": true,
    "prices_approved": false,
    "currency_ar": "ج.م",
    "currency_en": "EGP",
    "note_ar": "السعر عند اعتماد الإدارة",
    "note_en": "Price on management approval"
  },
  "categories": [
    {
      "id": "benches",
      "ar": "بنشات معملية",
      "en": "Laboratory benches"
    },
    {
      "id": "storage",
      "ar": "دواليب ووحدات تخزين",
      "en": "Storage units"
    },
    {
      "id": "hoods",
      "ar": "فيوم هود وخزانات",
      "en": "Fume hoods"
    },
    {
      "id": "services",
      "ar": "أحواض وخدمات",
      "en": "Sinks & services"
    },
    {
      "id": "seating",
      "ar": "كراسي وأثاث مساند",
      "en": "Seating & support"
    }
  ],
  "products": [
    {
      "id": "wall120",
      "cat": "benches",
      "ar": "بنش حائطي 120",
      "en": "Wall bench 120",
      "w": 1.2,
      "d": 0.6,
      "h": 0.9,
      "price": null,
      "color": "#cfd3ee"
    },
    {
      "id": "wall150",
      "cat": "benches",
      "ar": "بنش حائطي 150",
      "en": "Wall bench 150",
      "w": 1.5,
      "d": 0.6,
      "h": 0.9,
      "price": null,
      "color": "#cfd3ee"
    },
    {
      "id": "cent180",
      "cat": "benches",
      "ar": "بنش مركزي 180",
      "en": "Central bench 180",
      "w": 1.8,
      "d": 1.5,
      "h": 0.9,
      "price": null,
      "color": "#c4c9ea"
    },
    {
      "id": "cent240",
      "cat": "benches",
      "ar": "بنش مركزي 240",
      "en": "Central bench 240",
      "w": 2.4,
      "d": 1.5,
      "h": 0.9,
      "price": null,
      "color": "#c4c9ea"
    },
    {
      "id": "sink150",
      "cat": "benches",
      "ar": "بنش بحوض 150",
      "en": "Sink bench 150",
      "w": 1.5,
      "d": 0.6,
      "h": 0.9,
      "price": null,
      "color": "#bcc9e8"
    },
    {
      "id": "instr180",
      "cat": "benches",
      "ar": "بنش أجهزة ثقيلة 180",
      "en": "Instrument bench 180",
      "w": 1.8,
      "d": 0.75,
      "h": 0.9,
      "price": null,
      "color": "#b7bde2"
    },
    {
      "id": "cab90",
      "cat": "storage",
      "ar": "دولاب تخزين 90",
      "en": "Storage cabinet 90",
      "w": 0.9,
      "d": 0.45,
      "h": 1.8,
      "price": null,
      "color": "#d8d5ef"
    },
    {
      "id": "cabsafe",
      "cat": "storage",
      "ar": "دولاب أمان كيميائي",
      "en": "Chemical safety cabinet",
      "w": 0.9,
      "d": 0.6,
      "h": 1.8,
      "price": null,
      "color": "#d2cdea"
    },
    {
      "id": "shelf100",
      "cat": "storage",
      "ar": "رفوف علوية 100",
      "en": "Upper shelves 100",
      "w": 1.0,
      "d": 0.35,
      "h": 1.6,
      "price": null,
      "color": "#e2e0f3"
    },
    {
      "id": "hood120",
      "cat": "hoods",
      "ar": "فيوم هود 120",
      "en": "Fume hood 120",
      "w": 1.2,
      "d": 0.8,
      "h": 2.3,
      "price": null,
      "color": "#e6d9f2"
    },
    {
      "id": "hood150",
      "cat": "hoods",
      "ar": "فيوم هود 150",
      "en": "Fume hood 150",
      "w": 1.5,
      "d": 0.8,
      "h": 2.3,
      "price": null,
      "color": "#e6d9f2"
    },
    {
      "id": "sink140",
      "cat": "services",
      "ar": "حوض مزدوج 140",
      "en": "Double sink 140",
      "w": 1.4,
      "d": 0.6,
      "h": 0.9,
      "price": null,
      "color": "#c6dceb"
    },
    {
      "id": "prep120",
      "cat": "services",
      "ar": "طاولة تحضير 120",
      "en": "Preparation table 120",
      "w": 1.2,
      "d": 0.7,
      "h": 0.9,
      "price": null,
      "color": "#d5dcf0"
    },
    {
      "id": "stool",
      "cat": "seating",
      "ar": "كرسي معملي",
      "en": "Laboratory stool",
      "w": 0.45,
      "d": 0.45,
      "h": 0.55,
      "price": null,
      "color": "#e9e6f5"
    }
  ]
};
