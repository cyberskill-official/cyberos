-- Base schema fixture for the slice proof (gen-draft-v1/v2; architecture §8). A declared, read-only input: the tables
-- the slice builds on (people, projects, membership with admission), not the slice itself. The generated migration
-- runs after this file. The platform provides the `auth` schema (auth.uid() = the signed-in user's id) and the
-- database roles `anon` and `authenticated`.

create table users (
  id          uuid primary key,                 -- = the authentication provider's user id
  email       text not null unique,
  admitted_at timestamptz,                      -- null = signed in but not admitted (admission is separate from sign-in)
  created_at  timestamptz not null default now()
);

create table projects (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  created_at  timestamptz not null default now(),
  created_by  uuid not null references users(id)
);

create table memberships (
  id             uuid primary key default gen_random_uuid(),
  project_id     uuid not null references projects(id),
  user_id        uuid not null references users(id),
  effective_from timestamptz not null default now(),
  effective_to   timestamptz,                   -- null = current; a removed member has it set
  created_at     timestamptz not null default now()
);

-- True when p_user is an admitted, current member of p_project. The one membership test the slice uses.
create function is_current_member(p_project uuid, p_user uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from memberships m join users u on u.id = m.user_id
    where m.project_id = p_project and m.user_id = p_user and m.effective_to is null and u.admitted_at is not null
  );
$$;
