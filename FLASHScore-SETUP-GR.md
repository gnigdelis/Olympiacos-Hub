# Flashscore EuroLeague integration – οδηγίες εγκατάστασης

## Τι αλλάζει
- Προστίθεται νέα Supabase Edge Function: `olympiacos-flashscore-basketball`.
- Η εφαρμογή δοκιμάζει πρώτα το δημόσιο feed του Flashscore για αγώνες EuroLeague του Ολυμπιακού.
- Το SportScore παραμένει ενεργό για μεγαλύτερο ιστορικό και για GBL, καθώς και ως fallback όταν το Flashscore δεν απαντά.
- Δεν αλλάζει η υπάρχουσα function βαθμολογιών `olympiacos-standings`.

## 1. Deploy της νέας Supabase Function
1. Άνοιξε Supabase Dashboard → Edge Functions.
2. Δημιούργησε function με όνομα `olympiacos-flashscore-basketball`.
3. Αντικατάστησε το `index.ts` με το αρχείο:
   `supabase/functions/olympiacos-flashscore-basketball/index.ts`
4. Κάνε Deploy.

## 2. Test
Κάλεσε τη function με GET. Αναμενόμενη μορφή:
- `success: true`
- `source: "Flashscore public basketball feed"`
- `matches`: λίστα αγώνων EuroLeague
- κάθε αγώνας έχει `id`, `time`, `home`, `away`, `home_score`, `away_score`, `status`, `periods`, `url`.

Αν το Flashscore απορρίψει το αίτημα ή αλλάξει το feed, η function επιστρέφει `success: false` και η εφαρμογή συνεχίζει με SportScore.

## 3. Ενημέρωση εφαρμογής
Το ενημερωμένο `src/App.tsx` καλεί τη νέα function αυτόματα. Εγκατάστησε dependencies με `npm install` και εκτέλεσε `npm run build`.

## Σημειώσεις
- Το Flashscore feed είναι ανεπίσημο και μη τεκμηριωμένο δημόσιο endpoint. Το `x-fsign` μπορεί να αλλάξει και η πρόσβαση μπορεί να περιοριστεί. Δεν υπάρχει εγγύηση διαθεσιμότητας.
- Η πρώτη έκδοση ενσωματώνει πρόγραμμα/αποτελέσματα και σκορ ανά περίοδο. Δεν έχει προστεθεί ακόμη αναλυτικό box score ανά παίκτη ή στατιστικά ομάδων.
- Το ZIP δεν περιλαμβάνει `.env.local`, `node_modules` ή `dist`. Κράτησε το δικό σου `.env.local` ιδιωτικό.
