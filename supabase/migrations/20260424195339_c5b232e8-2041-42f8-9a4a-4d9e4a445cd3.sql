SELECT cron.schedule(
  'pagarme-sync-recipients-6h',
  '0 */6 * * *',
  $$
  SELECT net.http_post(
    url := 'https://srywjcuhdbgcsgzdwpzt.supabase.co/functions/v1/pagarme-sync-all-recipients',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InNyeXdqY3VoZGJnY3NnemR3cHp0Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzIxMzc4MDAsImV4cCI6MjA4NzcxMzgwMH0.7epGIRoqVAUZ6vqLhOuyzEKcPx4Hx9rgy7L2MZbq55E'
    ),
    body := '{}'::jsonb
  );
  $$
);