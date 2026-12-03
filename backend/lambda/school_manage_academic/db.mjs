/**
 * File: db.mjs
 * Lambda: school_manage_academic
 * Description: PostgreSQL Pool Manager using AWS SSM Parameter Store.
 *              Reads credentials from SSM parameter 'School-data'.
 *              Exports getPool(), dbExecute() for transactional CALL procedures.
 */

import { SSMClient, GetParameterCommand } from '@aws-sdk/client-ssm';
import pkg from 'pg';

const { Pool } = pkg;

const SSM_PARAM_NAME = 'School-data';
const ssmClient = new SSMClient({ region: process.env.AWS_REGION || 'ap-south-1' });
let pool = null;
let poolPromise = null;

/**
 * Reads database credentials from AWS SSM Parameter Store.
 * @returns {Promise<Object>} Parsed JSON credentials object.
 */
async function getCredentials() {
    const command = new GetParameterCommand({
        Name: SSM_PARAM_NAME,
        WithDecryption: true
    });
    const response = await ssmClient.send(command);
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
 * Runs a callback inside an explicit transaction and always releases the client.
 * Rolls back automatically if the callback throws or returns { success: false }.
 */
export async function dbTransaction(orgId, callback) {
    const p = await getPool();
    const client = await p.connect();
    let releaseError = null;
    try {
        await client.query('BEGIN');
        if (orgId) {
            await client.query("SELECT set_config('app.current_org_id', $1::text, true)", [String(orgId)]);
        }
        const res = await callback(client);
        if (res && res.success === false) {
            await client.query('ROLLBACK');
        } else {
            await client.query('COMMIT');
        }
        return res;
    } catch (err) {
        try {
            await client.query('ROLLBACK');
        } catch (rbErr) {
            releaseError = rbErr;
            console.error('[DB ROLLBACK ERROR]', rbErr);
        }
        console.error('[DB TRANSACTION ERROR]', err);
        throw err;
    } finally {
        client.release(releaseError || undefined);
    }
}

/**
 * Executes a transactional PostgreSQL CALL procedure for academic management.
 * Sets tenant context (app.current_org_id) within the transaction.
 * @param {string} queryText - The SQL CALL statement.
 * @param {Array}  values    - Positional parameter values.
 * @param {number} orgId     - Tenant org ID for row-level security context.
 * @returns {Promise<Object|null>} The p_response JSONB from the procedure.
 */
export async function dbExecute(queryText, values, orgId) {
    const p = await getPool();
    const client = await p.connect();
    let releaseError = null;
    try {
        await client.query('BEGIN');
        await client.query("SELECT set_config('app.current_org_id', $1::text, true)", [String(orgId)]);
        const res = await client.query(queryText, values);
        await client.query('COMMIT');
        const rawResponse = res.rows?.length > 0 ? res.rows[0].p_response : null;
        return typeof rawResponse === 'string' ? JSON.parse(rawResponse) : rawResponse;
    } catch (err) {
        try {
            await client.query('ROLLBACK');
        } catch (rbErr) {
            releaseError = rbErr;
            console.error('[DB ROLLBACK ERROR]', rbErr);
        }
        console.error('[DB EXECUTE ERROR]', err);
        throw err;
    } finally {
        client.release(releaseError || undefined);
    }
}

export async function dbQueryRaw(queryText, values) {
    const p = await getPool();
    try {
        const res = await p.query(queryText, values);
        return res.rows;
    } catch (err) {
        console.error('[DB QUERY RAW ERROR]', err);
        throw err;
    }
}
