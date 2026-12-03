/**
 * File: db.mjs
 * Lambda: school_get_academic
 * Description: PostgreSQL Pool Manager using AWS SSM Parameter Store.
 *              Reads credentials from SSM parameter 'School-data'.
 *              Exports getPool(), dbQuery() for read-only SELECT functions.
 */

import { SSMClient, GetParameterCommand } from '@aws-sdk/client-ssm';
import pkg from 'pg';

const { Pool } = pkg;

const SSM_PARAM_NAME = 'School-data';
let pool = null;
let poolPromise = null;

/**
 * Reads database credentials from AWS SSM Parameter Store.
 * @returns {Promise<Object>} Parsed JSON credentials object.
 */
async function getCredentials() {
    const client = new SSMClient({ region: process.env.AWS_REGION || 'ap-south-1' });
    const command = new GetParameterCommand({
        Name: SSM_PARAM_NAME,
        WithDecryption: true
    });
    const response = await client.send(command);
    return JSON.parse(response.Parameter.Value);
}

/**
 * Initializes or returns the singleton PostgreSQL Pool.
 * @returns {Promise<Pool>} PostgreSQL pool instance.
 */
export async function getPool() {
    if (pool) return pool;
    if (!poolPromise) {
        poolPromise = (async () => {
            const creds = await getCredentials();
            const createdPool = new Pool({
            host: creds.host,
            port: creds.port || 5432,
            database: creds.database,
            user: creds.username,
            password: creds.password,
            max: Number(process.env.DB_POOL_MAX) || 2,
            idleTimeoutMillis: Number(process.env.DB_IDLE_TIMEOUT) || 10000,
            connectionTimeoutMillis: 5000,
            allowExitOnIdle: true,
            ssl: {
                rejectUnauthorized: false
            }
        });
            createdPool.on('error', (err) => console.error('[DB POOL ERROR]', err));
            pool = createdPool;
            return pool;
        })().catch((err) => {
            poolPromise = null;
            throw err;
        });
    }
    return poolPromise;
}

/**
 * Executes a read-only PostgreSQL SELECT query.
 * @param {string} queryText - The SQL query text.
 * @param {Array}  values    - Positional parameter values.
 * @returns {Promise<Object|null>} The scalar result JSONB from the function.
 */
export async function dbQuery(queryText, values) {
    const p = await getPool();
    try {
        const res = await p.query(queryText, values);
        const rawResult = res.rows?.length > 0 ? res.rows[0].result : null;
        return typeof rawResult === 'string' ? JSON.parse(rawResult) : rawResult;
    } catch (err) {
        console.error('[DB QUERY ERROR]', err);
        throw err;
    }
}

export async function dbExecute(queryText, values) {
    const p = await getPool();
    try {
        const res = await p.query(queryText, values);
        return res.rows;
    } catch (err) {
        console.error('[DB EXECUTE ERROR]', err);
        throw err;
    }
}
