import fs from "node:fs";

const source = fs.readFileSync("prisma/schema.prisma", "utf8");
const scalarTypes = new Set(["String", "Boolean", "Int", "BigInt", "Float", "Decimal", "DateTime", "Json", "Bytes", "Unsupported"]);

function blockMap(keyword) {
  const map = new Map();
  const re = new RegExp(`${keyword}\\s+(\\w+)\\s*\\{([\\s\\S]*?)\\n\\}`, "g");
  let match;
  while ((match = re.exec(source))) map.set(match[1], match[2]);
  return map;
}

const models = blockMap("model");
const enums = new Map();
{
  const enumRe = /enum\s+(\w+)\s*\{([^}]*)\}/g;
  let match;
  while ((match = enumRe.exec(source))) enums.set(match[1], match[2]);
}
const enumValues = new Map([...enums].map(([name, body]) => [name, new Set(body.split(/\s+/).map(v => v.trim()).filter(Boolean))]));

function modelFields(body) {
  const fields = new Map();
  for (const raw of body.split("\n")) {
    const line = raw.trim();
    if (!line || line.startsWith("//") || line.startsWith("@@")) continue;
    const m = line.match(/^(\w+)\s+([^\s]+)(.*)$/);
    if (!m) continue;
    fields.set(m[1], { typeToken: m[2], tail: m[3] });
  }
  return fields;
}

const fieldsByModel = new Map([...models].map(([name, body]) => [name, modelFields(body)]));
const failures = [];

for (const [modelName, fields] of fieldsByModel) {
  const seen = new Set();
  for (const [fieldName, field] of fields) {
    if (seen.has(fieldName)) failures.push(`${modelName}.${fieldName}: duplicate field`);
    seen.add(fieldName);
    const baseType = field.typeToken.replace(/[?\[\]]/g, "");
    const known = scalarTypes.has(baseType) || models.has(baseType) || enums.has(baseType);
    if (!known) failures.push(`${modelName}.${fieldName}: unknown type ${baseType}`);

    if (enums.has(baseType)) {
      const defaultMatch = field.tail.match(/@default\((\w+)\)/);
      if (defaultMatch && !enumValues.get(baseType)?.has(defaultMatch[1])) {
        failures.push(`${modelName}.${fieldName}: enum default ${defaultMatch[1]} not in ${baseType}`);
      }
    }

    const relationMatch = field.tail.match(/@relation\(([^)]*)\)/);
    if (relationMatch && models.has(baseType)) {
      const args = relationMatch[1];
      const localMatch = args.match(/fields:\s*\[([^\]]+)\]/);
      const refMatch = args.match(/references:\s*\[([^\]]+)\]/);
      if (localMatch || refMatch) {
        if (!localMatch || !refMatch) {
          failures.push(`${modelName}.${fieldName}: relation must specify both fields and references`);
        } else {
          const locals = localMatch[1].split(",").map(v => v.trim()).filter(Boolean);
          const refs = refMatch[1].split(",").map(v => v.trim()).filter(Boolean);
          if (locals.length !== refs.length) failures.push(`${modelName}.${fieldName}: relation fields/references length mismatch`);
          for (const local of locals) if (!fields.has(local)) failures.push(`${modelName}.${fieldName}: local relation field ${local} missing`);
          const target = fieldsByModel.get(baseType);
          for (const ref of refs) if (!target?.has(ref)) failures.push(`${modelName}.${fieldName}: target ${baseType}.${ref} missing`);
        }
      }
    }
  }
}

if (failures.length) {
  console.error(JSON.stringify({ status: "FAIL", models: models.size, enums: enums.size, failures }, null, 2));
  process.exit(1);
}
console.log(`Prisma semantic source audit PASS (${models.size} models; ${enums.size} enums; relation/type/default references coherent).`);
