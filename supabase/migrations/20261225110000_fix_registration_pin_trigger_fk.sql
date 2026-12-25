-- Fix signup failure: the PIN row references auth.users, so it must be created
-- after the auth.users row exists. Remove the plaintext PIN from user metadata
-- in the same transaction after storing only its bcrypt hash.
create or replace function private.capture_registration_app_pin()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_pin text;
begin
  v_pin := new.raw_user_meta_data->>'transaction_pin';

  if v_pin is not null then
    if v_pin !~ '^[0-9]{4}$' then
      raise exception using errcode='22023', message='Transaction PIN must be exactly 4 digits';
    end if;

    insert into private.account_app_pins(user_id,pin_hash,failed_attempts,locked_until,updated_at)
    values(new.id,extensions.crypt(v_pin,extensions.gen_salt('bf',12)),0,null,now())
    on conflict(user_id) do update
      set pin_hash=excluded.pin_hash,failed_attempts=0,locked_until=null,updated_at=now();

    update auth.users
      set raw_user_meta_data = coalesce(raw_user_meta_data, '{}'::jsonb) - 'transaction_pin'
      where id = new.id;
  end if;

  return new;
end;
$$;

drop trigger if exists sayyeed_capture_registration_app_pin on auth.users;
create trigger sayyeed_capture_registration_app_pin
after insert on auth.users
for each row execute function private.capture_registration_app_pin();
