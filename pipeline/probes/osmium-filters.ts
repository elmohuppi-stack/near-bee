/** Zeigt die osmium-Ausdrücke, die aus den Tag-Gruppen fallen. Wird vom Makefile
 *  benutzt, damit die Tag-Definition nur an einer Stelle steht. */
import { osmiumFilterExpressions } from '../sources/osm-tags.ts'
process.stdout.write(osmiumFilterExpressions().join(' '))
