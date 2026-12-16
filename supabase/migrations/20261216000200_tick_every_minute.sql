-- 집에서 나가기 1분 전 알람을 맞추려고 알림 서버를 1분마다 불러요. 여러 번 실행해도 결과가 같아요.
select cron.schedule('chore-tick', '* * * * *', $$
  select net.http_post(
    url := 'https://__PROJECT_REF__.supabase.co/functions/v1/tick',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', (select value from public.app_secrets where key = 'cron')),
    body := '{}'::jsonb
  );
$$);
