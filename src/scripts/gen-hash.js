import bcrypt from 'bcryptjs';

const passwords = ['mesero123', 'cocina123', 'cajero123'];
for (const pwd of passwords) {
  const hash = bcrypt.hashSync(pwd, 10);
  console.log(`${pwd}: ${hash}`);
}
