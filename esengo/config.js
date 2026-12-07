// Connexion au serveur Supabase du registre partagé (voir supabase/schema.sql).
// L'URL et la clé « anon » sont publiques par conception : la sécurité repose sur les règles RLS de supabase/schema.sql.
// Ne mettez jamais ici la clé « service_role ». Laissées vides, ESENGO reste un registre local à l'appareil.
window.ESENGO_CONFIG = {
  supabaseUrl: 'https://xzwdtjsxkwvtqqwqfevn.supabase.co',
  supabaseAnonKey: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Inh6d2R0anN4a3d2dHFxd3FmZXZuIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTE2MTI3NjIsImV4cCI6MjEwNzE4ODc2Mn0.MO9txGgXFWIGCaSLxOIF8VQog6SjdcXkCI8o373baT4'
};
