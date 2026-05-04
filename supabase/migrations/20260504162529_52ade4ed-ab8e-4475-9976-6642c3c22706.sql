ALTER TABLE public.support_chat_sessions
  ADD CONSTRAINT support_chat_sessions_restaurant_id_fkey
  FOREIGN KEY (restaurant_id) REFERENCES public.restaurants(id) ON DELETE CASCADE;