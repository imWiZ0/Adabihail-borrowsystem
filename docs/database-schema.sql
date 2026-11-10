SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET transaction_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

CREATE EXTENSION IF NOT EXISTS pg_trgm WITH SCHEMA public;

COMMENT ON EXTENSION pg_trgm IS 'text similarity measurement and index searching based on trigrams';

CREATE FUNCTION public.borrowing_status(p_state text, p_due_date date, p_today date, p_due_soon_days integer) RETURNS text
    LANGUAGE sql IMMUTABLE PARALLEL SAFE
    AS $$
  SELECT CASE
    WHEN p_state <> 'active'                  THEN p_state
    WHEN p_due_date < p_today                 THEN 'overdue'
    WHEN p_due_date - p_today <= p_due_soon_days THEN 'due_soon'
    ELSE 'active'
  END
$$;

CREATE FUNCTION public.set_updated_at() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
  BEGIN
    NEW.updated_at := now();
    RETURN NEW;
  END;
$$;

SET default_tablespace = '';
SET default_table_access_method = heap;

CREATE TABLE public.admin_sessions (
    token_hash character(64) NOT NULL,
    admin_id bigint NOT NULL,
    ip_address character varying(64),
    user_agent character varying(255),
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    expires_at timestamp with time zone NOT NULL
);

CREATE TABLE public.admins (
    id bigint NOT NULL,
    full_name character varying(120) NOT NULL,
    email character varying(254) NOT NULL,
    password_hash text NOT NULL,
    is_active boolean DEFAULT true NOT NULL,
    last_login_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);

ALTER TABLE public.admins ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.admins_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

CREATE TABLE public.books (
    id bigint NOT NULL,
    title character varying(200) NOT NULL,
    author character varying(150) NOT NULL,
    description text DEFAULT ''::text NOT NULL,
    category_id bigint,
    isbn character varying(20),
    publication_year smallint,
    total_copies integer DEFAULT 1 NOT NULL,
    cover_key character varying(255),
    is_archived boolean DEFAULT false NOT NULL,
    archived_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    publisher character varying(150),
    CONSTRAINT books_publication_year_check CHECK (((publication_year >= 1) AND (publication_year <= 2100))),
    CONSTRAINT books_total_copies_check CHECK (((total_copies >= 1) AND (total_copies <= 1000)))
);

ALTER TABLE public.books ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.books_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

CREATE TABLE public.borrowers (
    id bigint NOT NULL,
    full_name character varying(120) NOT NULL,
    phone character varying(20) NOT NULL,
    email character varying(254) NOT NULL,
    notes text DEFAULT ''::text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


ALTER TABLE public.borrowers ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.borrowers_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

CREATE TABLE public.borrowings (
    id bigint NOT NULL,
    reference character varying(16) NOT NULL,
    borrower_id bigint NOT NULL,
    book_id bigint NOT NULL,
    state character varying(16) DEFAULT 'pending'::character varying NOT NULL,
    source character varying(16) DEFAULT 'public'::character varying NOT NULL,
    start_date date NOT NULL,
    due_date date NOT NULL,
    original_due_date date NOT NULL,
    returned_on date,
    extension_count integer DEFAULT 0 NOT NULL,
    notes text DEFAULT ''::text NOT NULL,
    cancellation_reason character varying(500),
    approved_at timestamp with time zone,
    approved_by bigint,
    closed_at timestamp with time zone,
    closed_by bigint,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT borrowings_dates_check CHECK ((due_date > start_date)),
    CONSTRAINT borrowings_extension_count_check CHECK ((extension_count >= 0)),
    CONSTRAINT borrowings_return_date_check CHECK (((returned_on IS NULL) OR (returned_on >= start_date))),
    CONSTRAINT borrowings_returned_state_check CHECK ((((state)::text = 'returned'::text) = (returned_on IS NOT NULL))),
    CONSTRAINT borrowings_source_check CHECK (((source)::text = ANY ((ARRAY['public'::character varying, 'admin'::character varying])::text[]))),
    CONSTRAINT borrowings_state_check CHECK (((state)::text = ANY ((ARRAY['pending'::character varying, 'active'::character varying, 'returned'::character varying, 'cancelled'::character varying, 'rejected'::character varying])::text[])))
);

ALTER TABLE public.borrowings ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.borrowings_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

CREATE TABLE public.categories (
    id bigint NOT NULL,
    name character varying(80) NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);

ALTER TABLE public.categories ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.categories_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

CREATE TABLE public.schema_migrations (
    name character varying(255) NOT NULL,
    checksum character(64) NOT NULL,
    applied_at timestamp with time zone DEFAULT now() NOT NULL
);

ALTER TABLE ONLY public.admin_sessions ADD CONSTRAINT admin_sessions_pkey PRIMARY KEY (token_hash);
ALTER TABLE ONLY public.admins ADD CONSTRAINT admins_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.books ADD CONSTRAINT books_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.borrowers ADD CONSTRAINT borrowers_phone_unique UNIQUE (phone);
ALTER TABLE ONLY public.borrowers ADD CONSTRAINT borrowers_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.borrowings ADD CONSTRAINT borrowings_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.borrowings ADD CONSTRAINT borrowings_reference_unique UNIQUE (reference);
ALTER TABLE ONLY public.categories ADD CONSTRAINT categories_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.schema_migrations ADD CONSTRAINT schema_migrations_pkey PRIMARY KEY (name);

CREATE INDEX admin_sessions_admin_idx ON public.admin_sessions USING btree (admin_id);
CREATE INDEX admin_sessions_expires_idx ON public.admin_sessions USING btree (expires_at);
CREATE UNIQUE INDEX admins_email_unique ON public.admins USING btree (lower((email)::text));

CREATE INDEX books_archived_idx ON public.books USING btree (is_archived);
CREATE INDEX books_author_trgm_idx ON public.books USING gin (author public.gin_trgm_ops);
CREATE INDEX books_category_idx ON public.books USING btree (category_id);
CREATE INDEX books_created_at_idx ON public.books USING btree (created_at DESC);
CREATE INDEX books_title_trgm_idx ON public.books USING gin (title public.gin_trgm_ops);

CREATE INDEX borrowers_email_idx ON public.borrowers USING btree (lower((email)::text));
CREATE INDEX borrowers_email_trgm_idx ON public.borrowers USING gin (email public.gin_trgm_ops);
CREATE INDEX borrowers_name_trgm_idx ON public.borrowers USING gin (full_name public.gin_trgm_ops);
CREATE INDEX borrowers_phone_trgm_idx ON public.borrowers USING gin (phone public.gin_trgm_ops);
CREATE INDEX borrowings_book_state_idx ON public.borrowings USING btree (book_id, state);
CREATE INDEX borrowings_borrower_idx ON public.borrowings USING btree (borrower_id);
CREATE INDEX borrowings_created_at_idx ON public.borrowings USING btree (created_at DESC);
CREATE UNIQUE INDEX borrowings_one_open_per_borrower_book ON public.borrowings USING btree (borrower_id, book_id) WHERE ((state)::text = ANY ((ARRAY['pending'::character varying, 'active'::character varying])::text[]));
CREATE INDEX borrowings_start_date_idx ON public.borrowings USING btree (start_date);
CREATE INDEX borrowings_state_due_idx ON public.borrowings USING btree (state, due_date);

CREATE UNIQUE INDEX categories_name_unique ON public.categories USING btree (lower((name)::text));

CREATE TRIGGER admins_set_updated_at BEFORE UPDATE ON public.admins FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER books_set_updated_at BEFORE UPDATE ON public.books FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER borrowers_set_updated_at BEFORE UPDATE ON public.borrowers FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER borrowings_set_updated_at BEFORE UPDATE ON public.borrowings FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER categories_set_updated_at BEFORE UPDATE ON public.categories FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE ONLY public.admin_sessions ADD CONSTRAINT admin_sessions_admin_id_fkey FOREIGN KEY (admin_id) REFERENCES public.admins(id) ON DELETE CASCADE;
ALTER TABLE ONLY public.books ADD CONSTRAINT books_category_id_fkey FOREIGN KEY (category_id) REFERENCES public.categories(id) ON DELETE SET NULL;
ALTER TABLE ONLY public.borrowings ADD CONSTRAINT borrowings_approved_by_fkey FOREIGN KEY (approved_by) REFERENCES public.admins(id) ON DELETE SET NULL;
ALTER TABLE ONLY public.borrowings ADD CONSTRAINT borrowings_book_id_fkey FOREIGN KEY (book_id) REFERENCES public.books(id) ON DELETE RESTRICT;
ALTER TABLE ONLY public.borrowings ADD CONSTRAINT borrowings_borrower_id_fkey FOREIGN KEY (borrower_id) REFERENCES public.borrowers(id) ON DELETE RESTRICT;
ALTER TABLE ONLY public.borrowings ADD CONSTRAINT borrowings_closed_by_fkey FOREIGN KEY (closed_by) REFERENCES public.admins(id) ON DELETE SET NULL;