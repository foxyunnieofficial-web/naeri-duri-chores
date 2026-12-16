-- 내리 근무 시간 (월~금 9~18시, 8시에 나가서 18:40 도착). 이미 저장한 값이 있으면 그대로 둬요.
update household
set prefs = jsonb_set(coalesce(prefs, '{}'::jsonb), '{내리}',
  coalesce(prefs->'내리', '{}'::jsonb) || '{"work":{"days":[1,2,3,4,5],"start":"09:00","end":"18:00","leave":"08:00","home":"18:40"}}'::jsonb)
where id = 1 and (prefs->'내리'->'work') is null;
