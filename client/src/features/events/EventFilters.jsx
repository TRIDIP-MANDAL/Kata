import Button from '../../components/ui/Button.jsx';

const CATEGORIES = ['concert', 'conference', 'sports', 'theatre', 'other'];

const inputClass =
  'mt-1 w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-indigo-500 focus:outline-none';

function EventFilters({ filters, onChange, onReset, validationError }) {
  const handleFieldChange = (field) => (event) => {
    onChange(field, event.target.value);
  };

  return (
    <div className="mb-6 rounded-lg border border-gray-200 bg-white p-4 shadow-sm">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <label className="text-xs font-medium text-gray-700">
          Search
          <input
            type="text"
            value={filters.name}
            onChange={handleFieldChange('name')}
            placeholder="Event name"
            className={inputClass}
          />
        </label>

        <label className="text-xs font-medium text-gray-700">
          Venue
          <input
            type="text"
            value={filters.venue}
            onChange={handleFieldChange('venue')}
            placeholder="Venue"
            className={inputClass}
          />
        </label>

        <label className="text-xs font-medium text-gray-700">
          Category
          <select
            value={filters.category}
            onChange={handleFieldChange('category')}
            className={inputClass}
          >
            <option value="">All categories</option>
            {CATEGORIES.map((category) => (
              <option key={category} value={category} className="capitalize">
                {category.charAt(0).toUpperCase() + category.slice(1)}
              </option>
            ))}
          </select>
        </label>

        <div className="grid grid-cols-2 gap-2">
          <label className="text-xs font-medium text-gray-700">
            Min Price
            <input
              type="number"
              min="0"
              value={filters.minPrice}
              onChange={handleFieldChange('minPrice')}
              placeholder="0"
              className={inputClass}
            />
          </label>
          <label className="text-xs font-medium text-gray-700">
            Max Price
            <input
              type="number"
              min="0"
              value={filters.maxPrice}
              onChange={handleFieldChange('maxPrice')}
              placeholder="500"
              className={inputClass}
            />
          </label>
        </div>

        <label className="text-xs font-medium text-gray-700">
          Start Date
          <input
            type="date"
            value={filters.startDate}
            onChange={handleFieldChange('startDate')}
            className={inputClass}
          />
        </label>

        <label className="text-xs font-medium text-gray-700">
          End Date
          <input
            type="date"
            value={filters.endDate}
            onChange={handleFieldChange('endDate')}
            className={inputClass}
          />
        </label>

        <div className="flex items-end">
          <Button variant="secondary" onClick={onReset} className="w-full sm:w-auto">
            Reset
          </Button>
        </div>
      </div>

      {validationError && (
        <p role="alert" className="mt-3 text-sm text-red-600">
          {validationError}
        </p>
      )}
    </div>
  );
}

export default EventFilters;
