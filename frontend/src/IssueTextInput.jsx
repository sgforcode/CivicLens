export const issueTextLimits = { title: 50, description: 100 };

export function countCharacters(value) {
  return Array.from(value).length;
}

export function IssueTextInput({ name, value, onValueChange, ...props }) {
  const Input = name === 'description' ? 'textarea' : 'input';
  const limit = issueTextLimits[name];

  function handleChange(event) {
    const nextValue = event.target.value;
    const nextLength = countCharacters(nextValue);
    // Existing reports may be over the limit. Let users shorten them in steps.
    if (nextLength <= limit || nextLength < countCharacters(value)) {
      onValueChange(nextValue);
    }
  }

  return <Input {...props} name={name} value={value} onChange={handleChange} />;
}
