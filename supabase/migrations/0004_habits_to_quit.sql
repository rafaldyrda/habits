-- Feature 2: habits to quit. Additions only.
alter table public.habits
  add column kind text not null default 'build' check (kind in ('build', 'quit')),
  add column replacement text check (char_length(replacement) <= 120);
