import LinkedDB from '../LinkedDB';

import { DBBinding } from '../../../../types';

const linkedKeys = [
    { prop: 'userId', type: 'array' },
    { prop: 'loginToken', type: 'string' }
] as const;

export class DBSCDB extends LinkedDB<DBBinding, typeof linkedKeys> {
    constructor() {
        super('dbsc.db', linkedKeys);
    }
}

const dbscDB = new DBSCDB();
export default dbscDB;
