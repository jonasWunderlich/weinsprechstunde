import { WineSchemaField } from '@weinsprechstunde/shared';
import schemaJson from '../../../../../../wine-schema.json';

/**
 * WineSchema des Editors: direkt aus `wine-schema.json` im Projekt-Root (Req 18.2), damit
 * neue Schema-Felder ohne Code-Änderung im Formular erscheinen (Vertrag import-format,
 * Schema-Regeln).
 */
export const DEFAULT_WINE_SCHEMA: WineSchemaField[] = schemaJson as WineSchemaField[];
