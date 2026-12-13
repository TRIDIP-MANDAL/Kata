import dbConnection from '../model/dbInstance.js';

const createUser = async (data) => {
    const { name, email, password, role='user' } = data;

    return dbConnection.query(
        `INSERT INTO users (id, name, email, password, role)
     VALUES ((SELECT COALESCE(MAX(id), 0) + 1 FROM users), $1, $2, $3, $4)
     RETURNING id`,
        [name.trim(), email.trim(), password, role],
    );
};

const findUserByEmail = async (email) => {
    return dbConnection.query(
        'SELECT id, name, email, password, role FROM users WHERE LOWER(email) = LOWER($1)',
        [email],
    );
};

export { createUser, findUserByEmail };