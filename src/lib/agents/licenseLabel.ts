/** "Licensed Real Estate Salesperson" etc. — the words NY advertising rules expect next to the agent's name. */
export function licenseTypeLabel(type: string | null | undefined) {
  if (type === 'broker') return 'Licensed Real Estate Broker'
  if (type === 'associate_broker') return 'Licensed Associate Real Estate Broker'
  return 'Licensed Real Estate Salesperson'
}
