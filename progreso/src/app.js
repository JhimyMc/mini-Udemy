const express = require('express');
const pool = require('./db');
const { registrarPeticiones } = require('./aws');

const app = express();
app.use(registrarPeticiones);
app.use(express.json());

// Consulta otro microservicio: devuelve el JSON, null si responde 404, o lanza error.
async function obtener(url) {
    const respuesta = await fetch(url);
    if (respuesta.status === 404) return null;
    if (!respuesta.ok) throw new Error(`Error al consultar ${url}`);
    return respuesta.json();
}

// Obtiene la inscripción y el curso asociado (para saber el total de lecciones).
async function obtenerInscripcionYCurso(inscripcionId) {
    const inscripcion = await obtener(`${process.env.INSCRIPCIONES_URL}/inscripciones/${inscripcionId}`);
    if (!inscripcion) return null;
    const curso = await obtener(`${process.env.CURSOS_URL}/cursos/${inscripcion.curso_id}`);
    if (!curso) return null;
    return { inscripcion, curso };
}

const esEnteroPositivo = (v) => Number.isInteger(Number(v)) && Number(v) > 0;

app.get('/health', (req, res) => {
    res.json({ estado: 'ok', servicio: 'progreso' });
});

app.get('/progreso', async (req, res) => {
    try {
        const result = await pool.query('SELECT * FROM progreso ORDER BY id');
        res.json(result.rows);
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Error al consultar progreso' });
    }
});

app.get('/progreso/inscripcion/:id', async (req, res) => {
    let datos;
    try {
        datos = await obtenerInscripcionYCurso(req.params.id);
    } catch (error) {
        console.error(error);
        return res.status(503).json({ error: 'No se pudo contactar a Inscripciones o Cursos' });
    }
    if (!datos) {
        return res.status(404).json({ error: 'Inscripción no encontrada' });
    }
    try {
        const result = await pool.query(
            'SELECT COUNT(*)::int AS completadas FROM progreso WHERE inscripcion_id = $1',
            [req.params.id]
        );
        const completadas = result.rows[0].completadas;
        const total = datos.curso.total_lecciones;
        const porcentaje = Math.round((completadas / total) * 100);
        res.json({ inscripcion_id: Number(req.params.id), completadas, total, porcentaje });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Error al calcular el progreso' });
    }
});

app.post('/progreso', async (req, res) => {
    const { inscripcion_id, leccion } = req.body;
    if (!esEnteroPositivo(inscripcion_id) || !esEnteroPositivo(leccion)) {
        return res.status(400).json({ error: 'inscripcion_id y leccion deben ser enteros positivos' });
    }
    let datos;
    try {
        datos = await obtenerInscripcionYCurso(inscripcion_id);
    } catch (error) {
        console.error(error);
        return res.status(503).json({ error: 'No se pudo contactar a Inscripciones o Cursos' });
    }
    if (!datos) {
        return res.status(400).json({ error: 'La inscripción no existe' });
    }
    if (Number(leccion) > datos.curso.total_lecciones) {
        return res.status(400).json({ error: `El curso solo tiene ${datos.curso.total_lecciones} lecciones` });
    }
    try {
        const result = await pool.query(
            'INSERT INTO progreso (inscripcion_id, leccion) VALUES ($1, $2) RETURNING *',
            [inscripcion_id, leccion]
        );
        res.status(201).json(result.rows[0]);
    } catch (error) {
        if (error.code === '23505') {
            return res.status(409).json({ error: 'Esa lección ya fue registrada' });
        }
        console.error(error);
        res.status(500).json({ error: 'Error al registrar progreso' });
    }
});

app.delete('/progreso/:id', async (req, res) => {
    try {
        const result = await pool.query('DELETE FROM progreso WHERE id = $1 RETURNING *', [req.params.id]);
        if (result.rowCount === 0) {
            return res.status(404).json({ error: 'Registro de progreso no encontrado' });
        }
        res.json({ mensaje: 'Registro de progreso eliminado', progreso: result.rows[0] });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Error al eliminar progreso' });
    }
});

module.exports = app;
