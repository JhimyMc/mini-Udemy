const request = require('supertest');
const app = require('../src/app');
const pool = require('../src/db');

afterAll(async () => {
    await pool.end();
});

test('P1 - GET /health responde correctamente', async () => {
    const response = await request(app).get('/health');
    expect(response.statusCode).toBe(200);
    expect(response.body.servicio).toBe('progreso');
});

test('P2 - GET /progreso/inscripcion/1 devuelve 100 %', async () => {
    const response = await request(app).get('/progreso/inscripcion/1');
    expect(response.statusCode).toBe(200);
    expect(response.body.porcentaje).toBe(100);
});

test('P3 - GET /progreso/inscripcion/2 devuelve 33 %', async () => {
    const response = await request(app).get('/progreso/inscripcion/2');
    expect(response.statusCode).toBe(200);
    expect(response.body.porcentaje).toBe(33);
});

test('P4 - POST /progreso con lección válida responde 201', async () => {
    let id;
    try {
        const response = await request(app)
            .post('/progreso')
            .send({ inscripcion_id: 3, leccion: 1 });
        id = response.body.id;
        expect(response.statusCode).toBe(201);
    } finally {
        if (id) await pool.query('DELETE FROM progreso WHERE id = $1', [id]);
    }
});

test('P5 - POST /progreso con inscripción inexistente responde 400', async () => {
    const response = await request(app)
        .post('/progreso')
        .send({ inscripcion_id: 9999, leccion: 1 });
    expect(response.statusCode).toBe(400);
});

test('P6 - POST /progreso con lección mayor al total del curso responde 400', async () => {
    const response = await request(app)
        .post('/progreso')
        .send({ inscripcion_id: 1, leccion: 99 });
    expect(response.statusCode).toBe(400);
});

test('P7 - POST /progreso con lección repetida responde 409', async () => {
    const response = await request(app)
        .post('/progreso')
        .send({ inscripcion_id: 1, leccion: 1 });
    expect(response.statusCode).toBe(409);
});
