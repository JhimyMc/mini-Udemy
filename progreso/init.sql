CREATE TABLE progreso (
    id SERIAL PRIMARY KEY,
    inscripcion_id INTEGER NOT NULL,
    leccion INTEGER NOT NULL CHECK (leccion > 0),
    UNIQUE (inscripcion_id, leccion)
);

INSERT INTO progreso (inscripcion_id, leccion) VALUES
(1, 1), (1, 2), (1, 3),
(2, 1);
