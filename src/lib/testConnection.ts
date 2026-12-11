
import { supabase } from "./supabase";

export async function testSupabaseConnection() {
  const { data, error } = await supabase.auth.getSession();

  if (error) {
    console.error("Supabase error:", error.message);
    return false;
  }

  console.log("Supabase connection successful!");
  console.log("Session:", data.session);

  return true;
}
