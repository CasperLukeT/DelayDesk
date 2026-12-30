"""Store each handbook revision separately so an update can coexist with a running API."""

import json
from contextlib import closing

import psycopg2
from psycopg2.extras import execute_values


class VectorStore:
    def __init__(self, corpus: str, vectors: dict[str, list[float]]):
        self.corpus = corpus
        with closing(psycopg2.connect("", connect_timeout=5)) as connection, connection:
            with connection.cursor() as cursor:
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
        with closing(psycopg2.connect("", connect_timeout=3)) as connection, connection.cursor() as cursor:
            cursor.execute("""
                select note_id, 1 - (embedding <=> %s::vector) as cosine
                from delaydesk_search.notes
                where corpus = %s
            """, (json.dumps(vector), self.corpus))
            return dict(cursor.fetchall())
