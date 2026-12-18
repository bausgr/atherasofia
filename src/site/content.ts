// Contact details shown on the public site. Edit here and redeploy; an empty value hides that item.
// Not in the database on purpose: they change rarely and need no admin screen.
export const contact = {
  /** As shown, e.g. '210 6800000'. The tel: link is built from the digits. */
  phone: '210 608 0531',
  email: 'info@atherasofia.gr',
  /** E.g. 'Δευτέρα–Παρασκευή 14:00–21:00'. */
  hours: '',
  facebook: '',
  instagram: '',
};

/** Seasonal touches on the public site. Set snow to false after the holidays. */
export const seasonal = {
  snow: true,
};

/** The two branches, with the map positions used on the old site. */
export const branches = [
  {
    name: 'Ηρακλείτου 92 & Π. Μπακογιάννη 82',
    area: 'Πάτημα Χαλανδρίου',
    levels: 'Λύκειο, Πανελλαδικές',
    lat: 38.031534,
    lng: 23.846136,
  },
  {
    name: 'Μελίνας Μερκούρη 36',
    area: 'Πάτημα Χαλανδρίου',
    levels: 'Δημοτικό, Γυμνάσιο',
    lat: 38.028341,
    lng: 23.840137,
  },
];
