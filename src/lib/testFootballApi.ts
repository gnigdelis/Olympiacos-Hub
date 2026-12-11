
import { supabase } from "./supabase";

export async function testFootballApi() {
  try {
    // 1. Έλεγχος υπάρχουσας συνεδρίας
    const { data: sessionData, error: sessionError } =
      await supabase.auth.getSession();

    if (sessionError) {
      throw sessionError;
    }

    let accessToken = sessionData.session?.access_token;

    // 2. Ανώνυμη σύνδεση αν δεν υπάρχει συνεδρία
    if (!accessToken) {
      const { data, error } =
        await supabase.auth.signInAnonymously();

      if (error) {
        throw error;
      }

      if (!data.session) {
        throw new Error("Δεν δημιουργήθηκε ενεργή συνεδρία.");
      }

      accessToken = data.session.access_token;
    }

    // 3. Ρυθμίσεις Supabase
    const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
    const publishableKey =
      import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

    if (!supabaseUrl || !publishableKey) {
      throw new Error("Λείπουν οι ρυθμίσεις Supabase.");
    }

    // 4. Αναζήτηση αγώνων Ολυμπιακού για όλη τη σεζόν
    const url = new URL(
      `${supabaseUrl}/functions/v1/smart-endpoint`
    );

    url.searchParams.set("action", "matches");
    url.searchParams.set("team", "soccer-olympiacos");

    // 5. Κλήση Supabase Edge Function
    const response = await fetch(url.toString(), {
      method: "GET",
      headers: {
        apikey: publishableKey,
        Authorization: `Bearer ${accessToken}`,
      },
    });

    const result = await response.json();

    console.log("HTTP status:", response.status);
    console.log("Αγώνες Ολυμπιακού:", result);

    if (!response.ok) {
      throw new Error(
        result.error || `HTTP error ${response.status}`
      );
    }

    console.log(
      `Βρέθηκαν ${Array.isArray(result) ? result.length : 0} αγώνες.`
    );

    return result;
  } catch (error) {
    console.error("Football API test failed:", error);
    return null;
  }
}
