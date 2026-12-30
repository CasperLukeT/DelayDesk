"""Store each handbook revision separately so an update can coexist with a running API."""

import json
from contextlib import closing

import psycopg2
from psycopg2.extras import execute_values


class VectorStore:
    def __init__(self, corpus: str, vectors: dict[str, list[float]]):
        self.corpus = corpus
        self.note_ids = frozenset(vectors)
        with closing(psycopg2.connect("", connect_timeout=5)) as connection, connection:
            with connection.cursor() as cursor:
                # Search and the assistant can initialise the same database together.
                cursor.execute("select pg_advisory_xact_lock(hashtext('delaydesk_search.notes'))")
                cursor.execute("""
                    create extension if not exists vector;
                    create schema if not exists delaydesk_search;
                    create table if not exists delaydesk_search.notes (
                        corpus text not null,
                        note_id text not null,
                        embedding vector(384) not null,
                        primary key (corpus, note_id)
                    )
                """)
                execute_values(cursor, """
                    insert into delaydesk_search.notes (corpus, note_id, embedding)
                    values %s on conflict (corpus, note_id)
                    do update set embedding = excluded.embedding
                """, [(corpus, key, json.dumps(vector)) for key, vector in vectors.items()])

    def similarities(self, vector: list[float]) -> dict[str, float]:
        # At handbook scale we can score every note, including low-ranked keyword hits.
        try:
            with closing(psycopg2.connect("", connect_timeout=2, options="-c statement_timeout=2000")) as db:
                with db.cursor() as cursor:
                    cursor.execute("""
                        select note_id, 1 - (embedding <=> %s::vector) as cosine
                        from delaydesk_search.notes
                        where corpus = %s
                    """, (json.dumps(vector), self.corpus))
                    scores = dict(cursor.fetchall())
        except psycopg2.Error:
            raise ConnectionError("The handbook index is unavailable") from None
        if scores.keys() != self.note_ids:
            raise ConnectionError("The handbook index is incomplete")
        return scores
