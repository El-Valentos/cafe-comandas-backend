export const validate = (schema) => {
  return (req, res, next) => {
    const errors = [];

    for (const [field, rules] of Object.entries(schema)) {
      const value = req.body[field];

      for (const rule of rules) {
        if (rule.required && (value === undefined || value === null || value === '')) {
          errors.push(`${field} es requerido`);
          break;
        }

        if (value !== undefined && value !== null) {
          if (rule.type === 'number' && (isNaN(value) || typeof value !== 'number')) {
            errors.push(`${field} debe ser un número`);
          }

          if (rule.type === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
            errors.push(`${field} debe ser un email válido`);
          }

          if (rule.type === 'string' && typeof value !== 'string') {
            errors.push(`${field} debe ser texto`);
          }

          if (rule.min !== undefined && value < rule.min) {
            errors.push(`${field} debe ser mayor o igual a ${rule.min}`);
          }

          if (rule.max !== undefined && value > rule.max) {
            errors.push(`${field} debe ser menor o igual a ${rule.max}`);
          }

          if (rule.enum && !rule.enum.includes(value)) {
            errors.push(`${field} debe ser uno de: ${rule.enum.join(', ')}`);
          }

          if (rule.pattern && !rule.pattern.test(value)) {
            errors.push(`${field} tiene formato inválido`);
          }
        }
      }
    }

    if (errors.length > 0) {
      return res.status(400).json({ errors });
    }

    next();
  };
};

export const schemas = {
  login: {
    email: [{ required: true, type: 'email' }],
    password: [{ required: true, type: 'string', min: 6 }]
  },

  orderItem: {
    product_id: [{ required: true, type: 'number', min: 1 }],
    quantity: [{ required: true, type: 'number', min: 1, max: 99 }],
    modifications: [{ type: 'array' }]
  },

  checkout: {
    payment_method: [{ required: true, enum: ['cash', 'card', 'transfer'] }],
    tip_amount: [{ type: 'number', min: 0 }],
    discount: [{ type: 'number', min: 0 }]
  },

  product: {
    name: [{ required: true, type: 'string', min: 2, max: 100 }],
    price: [{ required: true, type: 'number', min: 0.01 }],
    category: [{ required: true, enum: ['bebidas', 'comidas', 'pastelería', 'postres'] }],
    kitchen_station: [{ enum: ['bar', 'kitchen', 'pastry'] }],
    prep_time_minutes: [{ type: 'number', min: 1, max: 120 }]
  }
};
