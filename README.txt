OLYMPIACOS HUB - OFFICIAL LEAGUE SOURCES

Περιεχόμενα:
- src/App.tsx
- supabase/functions/olympiacos-standings/index.ts

Τι αλλάζει:
1) EuroLeague: επίσημα endpoints api-live.euroleague.net για season/round standings και club crests.
2) UEFA: κοινός μηχανισμός που ελέγχει Champions League (competitionId 1), Europa League (3) και Conference League (2019) για τη σεζόν 2026-27 και επιλέγει τη διοργάνωση στην οποία βρίσκεται ο Ολυμπιακός.
3) Η εφαρμογή λαμβάνει το logoUrl από την ίδια την πηγή της κάθε διοργάνωσης και το προτιμά στον πίνακα.
4) Super League και GBL κρατούν τις υπάρχουσες πηγές τους.

Εγκατάσταση:
- Αντικατάσταση src/App.tsx στο project.
- Στο Supabase Edge Function olympiacos-standings αντικατάσταση του index.ts με το αρχείο του ZIP και Deploy Updates.
- Δεν αλλάζει κανένα Secret. Το API_NINJAS_KEY συνεχίζει να απαιτείται μόνο για Super League.

Σημαντικός έλεγχος:
- Έγινε επιτυχώς TypeScript project check (tsc -b) για το App.tsx.
- Δεν εκτελέστηκε Vite production build στο περιβάλλον δημιουργίας, επειδή το ZIP του project περιέχει Windows native dependencies και λείπει το Linux binding του Rolldown.
- Δεν ήταν δυνατή η ζωντανή κλήση των επίσημων endpoints από το περιβάλλον δημιουργίας. Μετά το Deploy, ελέγχουμε το JSON της Function πριν θεωρήσουμε την ενσωμάτωση ολοκληρωμένη.
