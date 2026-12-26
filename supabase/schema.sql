-- =====================================================================
-- Lo conosci? — schema Supabase  (v2)
-- Incolla tutto nel SQL Editor del progetto e premi "Run".
-- Rieseguibile: non cancella dati esistenti.
-- =====================================================================

create extension if not exists pg_trgm  with schema extensions;
create extension if not exists unaccent with schema extensions;

-- ---------- Funzioni di utilità --------------------------------------

-- "  Ugo   FANTOZZÌ " -> "ugo fantozzi"     "Θανάσης ΒΈΓΓΟΣ" -> "θαναση βεγγοσ"
-- Il greco è convertito a mano (non dipende dal locale del server); ς -> σ.
create or replace function public.norm_text(t text) returns text
language sql immutable parallel safe set search_path = ''
as $$
  select btrim(regexp_replace(
    translate(
      lower(extensions.unaccent('extensions.unaccent'::regdictionary, coalesce(t, ''))),
      'ΑΒΓΔΕΖΗΘΙΚΛΜΝΞΟΠΡΣΤΥΦΧΨΩΪΫςϊϋΐΰ',
      'αβγδεζηθικλμνξοπρστυφχψωιυσιυιυ'),
    '\s+', ' ', 'g'))
$$;

-- "Anni '90" -> "anni-90"     "Ταινίες 80s" -> "ταινιεσ-80s"
create or replace function public.slugify(t text) returns text
language sql immutable parallel safe set search_path = ''
as $$
  select btrim(regexp_replace(public.norm_text(t), '[^a-z0-9α-ω]+', '-', 'g'), '-')
$$;

-- bit diversi tra due impronte visive (0 = identiche, 64 = opposte)
create or replace function public.phash_distance(a bigint, b bigint) returns int
language sql immutable parallel safe set search_path = ''
as $$ select bit_count((a # b)::bit(64))::int $$;

-- ---------- Paesi e regioni (lookup) --------------------------------
-- Un paese nuovo = una riga qui + le sue regioni + countries/<xx>.js nel sito.

create table if not exists public.countries (
  code text primary key check (code ~ '^[A-Z]{2}$'),   -- ISO 3166-1
  name text not null
);
insert into public.countries (code, name) values
  ('IT', 'Italia'), ('GR', 'Ελλάδα')
on conflict (code) do nothing;

create table if not exists public.regions (
  code text primary key,           -- IT: codice ISTAT (99 = estero) · altri: ISO 3166-2
  name text not null unique,
  area text not null
);
alter table public.regions
  add column if not exists country text not null default 'IT' references public.countries(code);
insert into public.regions (code, name, area) values
  ('01','Piemonte','Nord-ovest'), ('02','Valle d''Aosta','Nord-ovest'),
  ('03','Lombardia','Nord-ovest'), ('07','Liguria','Nord-ovest'),
  ('04','Trentino-Alto Adige','Nord-est'), ('05','Veneto','Nord-est'),
  ('06','Friuli-Venezia Giulia','Nord-est'), ('08','Emilia-Romagna','Nord-est'),
  ('09','Toscana','Centro'), ('10','Umbria','Centro'),
  ('11','Marche','Centro'), ('12','Lazio','Centro'),
  ('13','Abruzzo','Sud'), ('14','Molise','Sud'), ('15','Campania','Sud'),
  ('16','Puglia','Sud'), ('17','Basilicata','Sud'), ('18','Calabria','Sud'),
  ('19','Sicilia','Isole'), ('20','Sardegna','Isole'),
  ('99','Vivo all''estero','Estero')
on conflict (code) do nothing;

insert into public.regions (code, name, area, country) values
  ('GR-A','Ανατολική Μακεδονία και Θράκη','Βόρεια Ελλάδα','GR'),
  ('GR-B','Κεντρική Μακεδονία','Βόρεια Ελλάδα','GR'),
  ('GR-C','Δυτική Μακεδονία','Βόρεια Ελλάδα','GR'),
  ('GR-D','Ήπειρος','Βόρεια Ελλάδα','GR'),
  ('GR-E','Θεσσαλία','Κεντρική Ελλάδα','GR'),
  ('GR-G','Δυτική Ελλάδα','Κεντρική Ελλάδα','GR'),
  ('GR-H','Στερεά Ελλάδα','Κεντρική Ελλάδα','GR'),
  ('GR-I','Αττική','Αττική','GR'),
  ('GR-J','Πελοπόννησος','Πελοπόννησος','GR'),
  ('GR-F','Ιόνια Νησιά','Νησιά','GR'),
  ('GR-K','Βόρειο Αιγαίο','Νησιά','GR'),
  ('GR-L','Νότιο Αιγαίο','Νησιά','GR'),
  ('GR-M','Κρήτη','Νησιά','GR'),
  ('GR-99','Ζω στο εξωτερικό','Εξωτερικό','GR')
on conflict (code) do nothing;

-- ---------- Profili (facoltativi, uno per paese) --------------------
-- Il paese è la versione del gioco, non dove abita chi gioca: la stessa persona
-- può avere un profilo in Italia e uno in Grecia, ognuno con le regioni di quel paese.

create table if not exists public.profiles (
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  country     text not null default 'IT' references public.countries(code),
  birth_year  smallint check (birth_year between 1920 and 2020),
  region_code text references public.regions(code),
  gender      text check (gender in ('donna','uomo','non-binario','preferisco-non-dirlo')),
  consent_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  primary key (user_id, country)
);

-- Profili creati prima dei paesi: erano uno per persona, tutti italiani
alter table public.profiles
  add column if not exists country text not null default 'IT' references public.countries(code);
update public.profiles p set country = r.country
  from public.regions r where r.code = p.region_code and p.country <> r.country;
do $$
begin
  if (select i.indnatts from pg_index i
      where i.indrelid = 'public.profiles'::regclass and i.indisprimary) = 1 then
    alter table public.profiles drop constraint profiles_pkey;
    alter table public.profiles add primary key (user_id, country);
  end if;
  -- la regione deve essere del paese del profilo
  if not exists (select 1 from pg_constraint where conname = 'regions_code_country_key') then
    alter table public.regions add constraint regions_code_country_key unique (code, country);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'profiles_region_country_fkey') then
    alter table public.profiles add constraint profiles_region_country_fkey
      foreign key (region_code, country) references public.regions (code, country);
  end if;
end $$;

-- ---------- Proposte -------------------------------------------------

create table if not exists public.items (
  id            bigint generated always as identity primary key,
  title         text not null check (char_length(btrim(title)) between 2 and 80),
  title_norm    text generated always as (public.norm_text(title)) stored,
  description   text check (char_length(description) <= 500),
  category      text not null check (category in
                  ('meme','personaggio','evento','tv','musica','sport','altro')),
  media_type    text not null check (media_type in ('image','youtube')),
  image_path    text check (char_length(image_path) < 300),
  image_sha256  text check (image_sha256 ~ '^[0-9a-f]{64}$'),   -- file identico
  image_phash   bigint,                                         -- impronta visiva
  youtube_id    text check (youtube_id ~ '^[A-Za-z0-9_-]{11}$'),
  youtube_start int  check (youtube_start between 0 and 86400),
  country       text not null default 'IT' check (country ~ '^[A-Z]{2}$'),
  created_by    uuid default auth.uid() references auth.users(id) on delete set null,
  approved      boolean not null default true,
  duplicate_of  bigint references public.items(id) on delete set null,
  created_at    timestamptz not null default now(),
  constraint items_media_ok check (
    (media_type = 'image'   and image_path is not null and youtube_id is null) or
    (media_type = 'youtube' and youtube_id is not null and image_path is null))
);
-- duplicati bloccati dentro lo stesso paese (lo stesso video può essere in gioco in Italia e in Grecia)
drop index if exists public.items_youtube_uq;
drop index if exists public.items_sha_uq;
create unique index if not exists items_country_youtube_uq on public.items (country, youtube_id)   where youtube_id   is not null;
create unique index if not exists items_country_sha_uq     on public.items (country, image_sha256) where image_sha256 is not null;
create index if not exists items_title_trgm on public.items using gin (title_norm extensions.gin_trgm_ops);
create index if not exists items_created_by_idx on public.items (created_by, created_at);

-- ---------- Tag ------------------------------------------------------

create table if not exists public.tags (
  id         bigint generated always as identity primary key,
  slug       text not null unique,
  name       text not null check (char_length(name) <= 30),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.item_tags (
  item_id    bigint not null references public.items(id) on delete cascade,
  tag_id     bigint not null references public.tags(id)  on delete cascade,
  added_by   uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (item_id, tag_id)
);
create index if not exists item_tags_tag_idx on public.item_tags (tag_id);
-- slug: lettere latine o greche, cifre e trattini
alter table public.tags drop constraint if exists tags_slug_check;
alter table public.tags add constraint tags_slug_check
  check (slug ~ '^[a-z0-9α-ω]+(-[a-z0-9α-ω]+)*$' and char_length(slug) <= 30);

-- ---------- Voti -----------------------------------------------------

create table if not exists public.votes (
  item_id    bigint   not null references public.items(id) on delete cascade,
  voter_id   uuid     not null default auth.uid() references auth.users(id) on delete cascade,
  score      smallint not null,
  scale      smallint not null default 5 check (scale in (5, 10)),
  created_at timestamptz not null default now(),
  primary key (item_id, voter_id),
  constraint votes_score_ok check (score between 1 and scale)
);
create index if not exists votes_voter_idx on public.votes (voter_id);

-- ---------- Segnalazioni ---------------------------------------------

create table if not exists public.reports (
  item_id     bigint not null references public.items(id) on delete cascade,
  reporter_id uuid   not null default auth.uid() references auth.users(id) on delete cascade,
  reason      text   not null check (reason in ('duplicato','inappropriato','copyright','altro')),
  note        text   check (char_length(note) <= 300),
  created_at  timestamptz not null default now(),
  primary key (item_id, reporter_id)
);

-- =====================================================================
-- Permessi: nessun accesso se non concesso qui sotto
-- =====================================================================

alter table public.countries enable row level security;
alter table public.regions   enable row level security;
alter table public.profiles  enable row level security;
alter table public.items     enable row level security;
alter table public.tags      enable row level security;
alter table public.item_tags enable row level security;
alter table public.votes     enable row level security;
alter table public.reports   enable row level security;

revoke all on public.countries, public.regions, public.profiles, public.items, public.tags,
              public.item_tags, public.votes, public.reports
  from anon, authenticated;

grant select on public.countries, public.regions, public.items, public.tags, public.item_tags to anon, authenticated;
grant select, insert (user_id, country, birth_year, region_code, gender),
              update (user_id, country, birth_year, region_code, gender, updated_at)
  on public.profiles to authenticated;
grant select, insert (item_id, score), update (score) on public.votes to authenticated;
grant select, insert (item_id, reason, note) on public.reports to authenticated;
-- items e tag si creano SOLO tramite la funzione create_item (controlli duplicati inclusi)

-- lettura pubblica
drop policy if exists "countries_read" on public.countries;
create policy "countries_read" on public.countries for select to anon, authenticated using (true);
drop policy if exists "regions_read"   on public.regions;
create policy "regions_read"   on public.regions   for select to anon, authenticated using (true);
drop policy if exists "tags_read"      on public.tags;
create policy "tags_read"      on public.tags      for select to anon, authenticated using (true);
drop policy if exists "item_tags_read" on public.item_tags;
create policy "item_tags_read" on public.item_tags for select to anon, authenticated using (true);
drop policy if exists "items_read"     on public.items;
create policy "items_read"     on public.items     for select to anon, authenticated
  using (approved or created_by = (select auth.uid()));

-- profilo: solo il proprietario
drop policy if exists "profiles_own" on public.profiles;
create policy "profiles_own" on public.profiles for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- voti: vedi solo i tuoi, voti solo come te stesso e solo item visibili
drop policy if exists "votes_read_own" on public.votes;
create policy "votes_read_own" on public.votes for select to authenticated
  using (voter_id = (select auth.uid()));
drop policy if exists "votes_insert_own" on public.votes;
create policy "votes_insert_own" on public.votes for insert to authenticated
  with check (
    voter_id = (select auth.uid())
    and exists (select 1 from public.items i
                where i.id = item_id and i.approved and i.duplicate_of is null));

-- cambiare idea: puoi modificare solo il punteggio del TUO voto (resta un voto per persona)
drop policy if exists "votes_update_own" on public.votes;
create policy "votes_update_own" on public.votes for update to authenticated
  using (voter_id = (select auth.uid()))
  with check (voter_id = (select auth.uid()));

-- segnalazioni
drop policy if exists "reports_read_own" on public.reports;
create policy "reports_read_own" on public.reports for select to authenticated
  using (reporter_id = (select auth.uid()));
drop policy if exists "reports_insert_own" on public.reports;
create policy "reports_insert_own" on public.reports for insert to authenticated
  with check (reporter_id = (select auth.uid()));

-- =====================================================================
-- Moderazione: 3 segnalazioni => proposta nascosta finché non la rivedi
-- =====================================================================

create or replace function public.auto_hide_reported() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if (select count(*) from public.reports where item_id = new.item_id) >= 3 then
    update public.items set approved = false where id = new.item_id;
  end if;
  return null;
end $$;

drop trigger if exists reports_auto_hide on public.reports;
create trigger reports_auto_hide after insert on public.reports
  for each row execute function public.auto_hide_reported();

-- =====================================================================
-- Statistiche (solo aggregati; voti normalizzati su scala 1–10)
--   n01 = (score-1)/(scale-1)  ->  0..1      avg_10 = 1 + 9·media(n01)
--   "lo conosce" = n01 >= 0.75  (cioè 4 o 5 su scala 1–5)
-- Le viste girano coi permessi del proprietario: Supabase le segnala come
-- "security definer view", qui è voluto perché espongono solo aggregati.
-- =====================================================================

drop view if exists public.item_stats_by_age;
drop view if exists public.item_stats_by_region;
drop view if exists public.item_stats cascade;

create view public.item_stats as
with v as (
  select item_id, (score - 1)::numeric / (scale - 1) as n01 from public.votes
)
select
  i.id, i.country, i.title, i.description, i.category, i.media_type,
  i.image_path, i.youtube_id, i.youtube_start, i.created_at,
  coalesce((select array_agg(t.name order by t.name)
            from public.item_tags it join public.tags t on t.id = it.tag_id
            where it.item_id = i.id), '{}') as tags,
  count(v.item_id)::int                                              as votes,
  round(1 + 9 * avg(v.n01), 2)                                       as avg_10,
  -- media "bayesiana": con pochi voti tende a 5,5 (evita che 1 voto alto vinca)
  round(1 + 9 * (coalesce(sum(v.n01), 0) + 5 * 0.5) / (count(v.item_id) + 5), 3) as rank_score,
  round(100.0 * count(v.item_id) filter (where v.n01 >= 0.75)
        / nullif(count(v.item_id), 0))::int                          as pct_known
from public.items i
left join v on v.item_id = i.id
where i.approved and i.duplicate_of is null
group by i.id;

create view public.item_stats_by_region as
select v.item_id, r.code as region_code, r.name as region, r.area,
  count(*)::int as votes,
  round(1 + 9 * avg((v.score - 1)::numeric / (v.scale - 1)), 2) as avg_10,
  round(100.0 * count(*) filter (where (v.score - 1)::numeric / (v.scale - 1) >= 0.75) / count(*))::int as pct_known
from public.votes v
join public.items    i on i.id = v.item_id and i.approved and i.duplicate_of is null
join public.profiles p on p.user_id = v.voter_id and p.country = i.country
join public.regions  r on r.code = p.region_code
group by v.item_id, r.code, r.name, r.area
having count(*) >= 10;                -- gruppi piccoli nascosti (privacy)

create view public.item_stats_by_age as
with b as (
  select v.item_id, v.score, v.scale,
    case
      when a < 18 then '<18'   when a < 25 then '18-24' when a < 35 then '25-34'
      when a < 45 then '35-44' when a < 55 then '45-54' when a < 65 then '55-64'
      else '65+' end as age_band
  from public.votes v
  join public.items    i on i.id = v.item_id and i.approved and i.duplicate_of is null
  join public.profiles p on p.user_id = v.voter_id and p.country = i.country
  cross join lateral (select extract(year from v.created_at)::int - p.birth_year as a) x
  where p.birth_year is not null
)
select item_id, age_band,
  count(*)::int as votes,
  round(1 + 9 * avg((score - 1)::numeric / (scale - 1)), 2) as avg_10,
  round(100.0 * count(*) filter (where (score - 1)::numeric / (scale - 1) >= 0.75) / count(*))::int as pct_known
from b
group by item_id, age_band
having count(*) >= 10;

grant select on public.item_stats, public.item_stats_by_region, public.item_stats_by_age
  to anon, authenticated;

-- Word cloud per regione: soglia più bassa (5) delle statistiche dettagliate (10).
-- Espone solo conteggi aggregati per proposta e regione, mai i singoli voti.
drop view if exists public.item_cloud_by_region;
create view public.item_cloud_by_region as
select v.item_id, i.title, p.region_code,
  count(*)::int as votes,
  (count(*) filter (where (v.score - 1)::numeric / (v.scale - 1) >= 0.75))::int as known
from public.votes v
join public.items    i on i.id = v.item_id and i.approved and i.duplicate_of is null
join public.profiles p on p.user_id = v.voter_id and p.country = i.country and p.region_code is not null
group by v.item_id, i.title, p.region_code
having count(*) >= 5;

-- Quante persone con regione nel profilo hanno votato (per dire "mancano voti")
drop view if exists public.region_voters;
create view public.region_voters as
select p.region_code, count(distinct v.voter_id)::int as voters
from public.profiles p
join public.votes v on v.voter_id = p.user_id
join public.items i on i.id = v.item_id and i.country = p.country
where p.region_code is not null
group by p.region_code;

grant select on public.item_cloud_by_region, public.region_voters to anon, authenticated;

-- =====================================================================
-- API (funzioni chiamate dal sito)
-- =====================================================================

-- Le versioni precedenti (senza paese) vanno tolte, sennò restano due funzioni omonime
drop function if exists public.next_items(int);
drop function if exists public.find_similar(text, text[], text, bigint, text);
drop function if exists public.create_item(text, text, text, text, text, text, bigint, text, int, text[]);

-- Prossime proposte da votare nel paese scelto: non tue, non ancora votate
create or replace function public.next_items(n int default 10, p_country text default 'IT')
returns setof public.item_stats
language sql stable security invoker set search_path = ''
as $$
  select s.* from public.item_stats s
  join public.items i on i.id = s.id
  where i.country = p_country
    and i.created_by is distinct from auth.uid()
    and not exists (select 1 from public.votes v
                    where v.item_id = s.id and v.voter_id = auth.uid())
  order by random()
  limit least(greatest(n, 1), 20);
$$;

-- Cerca proposte simili PRIMA di inviare.
-- match: 'exact' (stesso video / stesso file) | 'very_similar' (stessa foto
-- ritoccata) | 'similar' (titolo o tag simili: solo suggerimento)
create or replace function public.find_similar(
  p_title text default null, p_tags text[] default '{}',
  p_image_sha256 text default null, p_image_phash bigint default null,
  p_youtube_id text default null, p_country text default 'IT')
returns table (id bigint, title text, media_type text, image_path text,
               youtube_id text, match text, score numeric)
language sql stable security invoker set search_path = ''
as $$
  with q as (
    select public.norm_text(p_title) as t,
           coalesce(array(select public.slugify(x) from unnest(p_tags) x), '{}') as tags
  ),
  c as (
    select i.*,
      case when char_length(q.t) >= 2
           then extensions.similarity(i.title_norm, q.t) else 0 end as tsim,
      case when i.image_phash is not null and p_image_phash is not null
           then public.phash_distance(i.image_phash, p_image_phash) end as pdist,
      (select count(*) from public.item_tags it join public.tags tg on tg.id = it.tag_id
       where it.item_id = i.id and tg.slug = any(q.tags))::int as shared_tags
    from public.items i, q
    where i.approved and i.duplicate_of is null and i.country = p_country
  )
  select c.id, c.title, c.media_type, c.image_path, c.youtube_id,
    case when c.youtube_id = p_youtube_id or c.image_sha256 = p_image_sha256 then 'exact'
         when c.pdist <= 6 then 'very_similar'
         else 'similar' end as match,
    round((c.tsim + 0.1 * c.shared_tags)::numeric, 3) as score
  from c
  where c.youtube_id = p_youtube_id
     or c.image_sha256 = p_image_sha256
     or c.pdist <= 12
     or c.tsim >= 0.45
     or (c.tsim >= 0.2 and c.shared_tags >= 1)
     or c.shared_tags >= 3
  order by (c.youtube_id = p_youtube_id or c.image_sha256 = p_image_sha256) desc nulls last,
           c.pdist nulls last, score desc
  limit 5;
$$;

-- Crea una proposta con i suoi tag, in un colpo solo.
-- Se è un duplicato certo NON la crea e restituisce l'id dell'originale.
create or replace function public.create_item(
  p_title text, p_category text, p_media_type text,
  p_description text default null,
  p_image_path text default null, p_image_sha256 text default null, p_image_phash bigint default null,
  p_youtube_id text default null, p_youtube_start int default null,
  p_tags text[] default '{}', p_country text default 'IT')
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  uid    uuid := auth.uid();
  dup    bigint;
  new_id bigint;
  t      text;
  s      text;
  seen   text[] := '{}';
begin
  if uid is null then
    raise exception 'Non autenticato' using errcode = '42501';
  end if;
  if not exists (select 1 from public.countries c where c.code = p_country) then
    raise exception 'Paese non disponibile' using errcode = '22023';
  end if;
  if p_image_path is not null and p_image_path not like uid::text || '/%' then
    raise exception 'Percorso immagine non valido' using errcode = '42501';
  end if;
  if (select count(*) from public.items
      where created_by = uid and created_at > now() - interval '1 day') >= 20 then
    raise exception 'Hai già fatto 20 proposte oggi, riprova domani' using errcode = 'P0001';
  end if;

  -- duplicati certi: stesso video, stesso file, stessa foto ritoccata
  select coalesce(i.duplicate_of, i.id) into dup
  from public.items i
  where i.country = p_country
    and ((p_youtube_id   is not null and i.youtube_id   = p_youtube_id)
      or (p_image_sha256 is not null and i.image_sha256 = p_image_sha256)
      or (p_image_phash  is not null and i.image_phash is not null
          and i.approved and public.phash_distance(i.image_phash, p_image_phash) <= 6))
  order by (i.youtube_id = p_youtube_id or i.image_sha256 = p_image_sha256) desc nulls last,
           i.created_at
  limit 1;

  if dup is not null then
    return jsonb_build_object('status', 'duplicate', 'id', dup);
  end if;

  insert into public.items (title, description, category, media_type,
                            image_path, image_sha256, image_phash,
                            youtube_id, youtube_start, created_by, country)
  values (btrim(p_title), nullif(btrim(p_description), ''), p_category, p_media_type,
          p_image_path, p_image_sha256, p_image_phash,
          p_youtube_id, p_youtube_start, uid, p_country)
  returning id into new_id;

  foreach t in array coalesce(p_tags, '{}') loop
    s := public.slugify(t);
    continue when char_length(s) < 2 or char_length(s) > 30 or s = any(seen);
    seen := seen || s;
    if cardinality(seen) > 5 then
      raise exception 'Massimo 5 tag' using errcode = '22023';
    end if;
    insert into public.tags (slug, name, created_by)
    values (s, left(public.norm_text(t), 30), uid)
    on conflict (slug) do nothing;
    insert into public.item_tags (item_id, tag_id, added_by)
    select new_id, tg.id, uid from public.tags tg where tg.slug = s
    on conflict do nothing;
  end loop;

  return jsonb_build_object('status', 'created', 'id', new_id);
end $$;

-- SOLO PER TE (SQL Editor): unisce un duplicato nell'originale.
--   select public.merge_items(<id_duplicato>, <id_originale>);
create or replace function public.merge_items(p_duplicate bigint, p_original bigint)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if p_duplicate = p_original then
    raise exception 'Stesso item';
  end if;
  insert into public.votes (item_id, voter_id, score, scale, created_at)
    select p_original, voter_id, score, scale, created_at
    from public.votes where item_id = p_duplicate
    on conflict (item_id, voter_id) do nothing;
  delete from public.votes where item_id = p_duplicate;
  insert into public.item_tags (item_id, tag_id, added_by, created_at)
    select p_original, tag_id, added_by, created_at
    from public.item_tags where item_id = p_duplicate
    on conflict do nothing;
  update public.items set duplicate_of = p_original, approved = false where id = p_duplicate;
  update public.items set duplicate_of = p_original where duplicate_of = p_duplicate;
end $$;

revoke execute on function public.next_items(int, text) from public, anon;
revoke execute on function public.find_similar(text, text[], text, bigint, text, text) from public, anon;
revoke execute on function public.create_item(text, text, text, text, text, text, bigint, text, int, text[], text) from public, anon;
revoke execute on function public.merge_items(bigint, bigint) from public, anon, authenticated;
revoke execute on function public.auto_hide_reported() from public, anon, authenticated;
grant  execute on function public.next_items(int, text) to authenticated;
grant  execute on function public.find_similar(text, text[], text, bigint, text, text) to authenticated;
grant  execute on function public.create_item(text, text, text, text, text, text, bigint, text, int, text[], text) to authenticated;

-- =====================================================================
-- Storage immagini
-- =====================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('images', 'images', true, 2097152, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- ognuno gestisce solo la propria cartella <user-id>/...
drop policy if exists "images_upload_own_folder" on storage.objects;
create policy "images_upload_own_folder" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'images' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "images_read_own_folder" on storage.objects;
create policy "images_read_own_folder" on storage.objects
  for select to authenticated
  using (bucket_id = 'images' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "images_delete_own_folder" on storage.objects;
create policy "images_delete_own_folder" on storage.objects
  for delete to authenticated
  using (bucket_id = 'images' and (storage.foldername(name))[1] = (select auth.uid())::text);
