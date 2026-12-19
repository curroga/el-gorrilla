function Search({ filterCalles }) {
  return (
    <div className="calles-campo">
      <label htmlFor="calles-buscar">Buscar por nombre</label>
      <input id="calles-buscar" name="search" type="text" onChange={(event) => filterCalles(event.target.value)} />
    </div>
  )
}

export default Search
