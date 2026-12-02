# Source for the city guide pages in /guides/. Edit here, then run: python3 tools/make_guides.py
# Keep notes factual and timeless: no prices, opening hours or dates that go stale.

GUIDES = [
 dict(slug='paris', city='Paris', country='France', days=3,
  intro="Three days covers the river, the big museums and one hilltop neighbourhood if you group sights by area. This plan keeps each day on one side of the city, so you walk more and ride less.",
  plan=[
   ("The Left Bank and the Eiffel Tower", [
     ("Eiffel Tower", "Go early or near sunset; the summit has the longest queues."),
     ("Les Invalides", "Napoleon's tomb and the army museum, a short walk away."),
     ("Musée d'Orsay", "Impressionist paintings in a former railway station."),
     ("Saint-Germain-des-Prés", "Cafés and bookshops for the end of the day.")]),
   ("The islands and the Louvre", [
     ("Notre-Dame de Paris", "The cathedral reopened in December 2024 after the 2019 fire."),
     ("Sainte-Chapelle", "Stained glass that is best on a bright morning."),
     ("Louvre", "Book a timed entry and pick two or three wings rather than all of it."),
     ("Tuileries Garden", "Walk from the Louvre towards Place de la Concorde."),
     ("Musée de l'Orangerie", "Monet's Water Lilies, at the far end of the Tuileries.")]),
   ("Montmartre and the Arc de Triomphe", [
     ("Sacré-Cœur", "City views from the steps of the basilica."),
     ("Montmartre", "Place du Tertre and the quieter streets behind it."),
     ("Palais Garnier", "The opera house; the interior can be visited between performances."),
     ("Arc de Triomphe", "Climb to the roof for the view down the Champs-Élysées.")]),
  ],
  tips=["Book timed tickets for the Louvre, the Eiffel Tower summit and Sainte-Chapelle.", "The Métro is the quickest way between areas; most of these stops are walkable within a day."]),

 dict(slug='rome', city='Rome', country='Italy', days=3,
  intro="Rome rewards a plan by neighbourhood: one day for ancient Rome, one for the Vatican, one for the historic centre's squares and fountains.",
  plan=[
   ("Ancient Rome", [
     ("Colosseum", "Tickets are timed and usually combined with the Forum and Palatine."),
     ("Roman Forum", "The centre of ancient Rome, right next to the Colosseum."),
     ("Palatine Hill", "Ruins of imperial palaces and a view over the Forum."),
     ("Capitoline Museums", "Classical sculpture on the hill above the Forum."),
     ("Victor Emmanuel II Monument", "Its terrace looks back over everything you've seen.")]),
   ("The Vatican", [
     ("Vatican Museums", "Book ahead; the route ends at the Sistine Chapel."),
     ("Sistine Chapel", "Michelangelo's ceiling and Last Judgement."),
     ("St. Peter's Basilica", "Free to enter; dress codes apply to shoulders and knees."),
     ("Castel Sant'Angelo", "Walk along the Tiber from St. Peter's Square.")]),
   ("Squares and fountains", [
     ("Pantheon", "The best-preserved building of ancient Rome."),
     ("Piazza Navona", "Bernini's Fountain of the Four Rivers."),
     ("Trevi Fountain", "Early morning is the calmest time."),
     ("Spanish Steps", "Then up to the Pincio terrace or Villa Borghese."),
     ("Galleria Borghese", "Small, timed visits only, so book well ahead.")]),
  ],
  tips=["Book the Vatican Museums, the Colosseum and Galleria Borghese in advance.", "Churches, including St. Peter's, expect covered shoulders and knees."]),

 dict(slug='london', city='London', country='United Kingdom', days=3,
  intro="London is big, so a good three days picks one area at a time: Westminster, the City and South Bank, then the museums of South Kensington.",
  plan=[
   ("Westminster", [
     ("Westminster Abbey", "Coronation church of English monarchs."),
     ("Houses of Parliament", "See Big Ben from Westminster Bridge."),
     ("Buckingham Palace", "Check the Changing the Guard schedule before you go."),
     ("Trafalgar Square", "With the National Gallery on its north side."),
     ("National Gallery", "Free; pick a few rooms.")]),
   ("The City and the South Bank", [
     ("Tower of London", "Crown Jewels and the White Tower; go at opening time."),
     ("Tower Bridge", "Walk across, or visit the high-level walkways."),
     ("Borough Market", "Lunch stop on the south side of the river."),
     ("Tate Modern", "Free modern art in a former power station."),
     ("St Paul's Cathedral", "Across the Millennium Bridge from Tate Modern.")]),
   ("Museums and parks", [
     ("British Museum", "Free; the Rosetta Stone and Parthenon sculptures."),
     ("Natural History Museum", "In South Kensington, free like its neighbours."),
     ("Victoria and Albert Museum", "Design, fashion and decorative arts."),
     ("Hyde Park", "Walk through to Kensington Gardens.")]),
  ],
  tips=["Most major museums are free, but some take timed bookings at busy times.", "Pay for the Tube and buses with a contactless card or phone."]),

 dict(slug='barcelona', city='Barcelona', country='Spain', days=3,
  intro="Three days in Barcelona fits Gaudí, the Gothic Quarter and a hill with a view. Group Gaudí's buildings and you save a lot of crossing back and forth.",
  plan=[
   ("Gaudí's Barcelona", [
     ("Sagrada Família", "Book a timed ticket; tower visits are separate."),
     ("Casa Batlló", "On Passeig de Gràcia."),
     ("Casa Milà", "La Pedrera, a few blocks up the same avenue."),
     ("Park Güell", "Timed entry to the monumental zone; go late afternoon.")]),
   ("The old city", [
     ("Barcelona Cathedral", "In the heart of the Gothic Quarter."),
     ("Gothic Quarter", "Narrow streets around Plaça del Rei."),
     ("La Rambla", "Walk it once, then eat on the side streets."),
     ("La Boqueria", "Food market off La Rambla; best before noon."),
     ("Santa Maria del Mar", "Gothic church in El Born."),
     ("Picasso Museum", "Also in El Born; book a slot.")]),
   ("Montjuïc and the sea", [
     ("Montjuïc", "Take the cable car or funicular up."),
     ("National Art Museum of Catalonia", "Romanesque murals and a view over the city."),
     ("Barceloneta", "The city beach for the afternoon.")]),
  ],
  tips=["Sagrada Família, Park Güell and Casa Batlló sell timed tickets that often sell out.", "Keep valuables close on La Rambla and the Metro."]),

 dict(slug='amsterdam', city='Amsterdam', country='Netherlands', days=3,
  intro="Amsterdam's centre is compact, so three days lets you see the museums, the canal rings and a quieter neighbourhood at an easy pace.",
  plan=[
   ("Museumplein", [
     ("Rijksmuseum", "Rembrandt's Night Watch and the Dutch masters."),
     ("Van Gogh Museum", "Timed tickets only, so book ahead."),
     ("Vondelpark", "The city's main park, next to the museums.")]),
   ("The canal ring", [
     ("Anne Frank House", "Tickets are released online only, weeks in advance."),
     ("Jordaan", "Canals, small shops and cafés."),
     ("Westerkerk", "The church beside the Anne Frank House."),
     ("Dam Square", "With the Royal Palace on one side."),
     ("Canal cruise", "An hour on the water explains the city's layout.")]),
   ("Old centre and the east", [
     ("Oude Kerk", "Amsterdam's oldest building."),
     ("Rembrandt House Museum", "The painter's home and studio."),
     ("Hortus Botanicus", "One of the oldest botanical gardens in the world."),
     ("NEMO Science Museum", "Its roof terrace is a good view point.")]),
  ],
  tips=["Book the Anne Frank House and Van Gogh Museum early.", "Watch for bikes: bike lanes are not footpaths."]),

 dict(slug='lisbon', city='Lisbon', country='Portugal', days=3,
  intro="Lisbon is hilly, so this plan keeps each day to one area and uses trams and lifts for the climbs.",
  plan=[
   ("Belém", [
     ("Jerónimos Monastery", "Manueline architecture; arrive early."),
     ("Belém Tower", "On the river, a short walk from the monastery."),
     ("Monument to the Discoveries", "Climb it for the view of the river."),
     ("Pastéis de Belém", "The original custard-tart bakery.")]),
   ("Alfama and Baixa", [
     ("São Jorge Castle", "Views over the whole city."),
     ("Alfama", "Lisbon's oldest quarter; best on foot."),
     ("Lisbon Cathedral", "On the way down from the castle."),
     ("Praça do Comércio", "The grand riverside square."),
     ("Rua Augusta Arch", "Its top gives a view along Rua Augusta.")]),
   ("Chiado and Bairro Alto", [
     ("Santa Justa Lift", "A street lift up to Carmo."),
     ("Carmo Convent", "A church left roofless by the 1755 earthquake."),
     ("Chiado", "Cafés and old shops."),
     ("Miradouro de São Pedro de Alcântara", "Sunset viewpoint before dinner in Bairro Alto.")]),
  ],
  tips=["Wear shoes with grip; the stone pavements are slippery.", "Sintra is an easy day trip by train if you add a fourth day."]),

 dict(slug='florence', city='Florence', country='Italy', days=2,
  intro="Florence's centre is small enough for two full days, as long as you book the Uffizi and the Accademia ahead.",
  plan=[
   ("The Duomo and the Uffizi", [
     ("Florence Cathedral", "Free to enter the cathedral; the dome climb is booked separately."),
     ("Giotto's Campanile", "A climb with a view of the dome."),
     ("Piazza della Signoria", "With the Palazzo Vecchio and Loggia dei Lanzi."),
     ("Uffizi Gallery", "Botticelli and the Renaissance; book a time."),
     ("Ponte Vecchio", "The bridge lined with goldsmiths.")]),
   ("David and the Oltrarno", [
     ("Galleria dell'Accademia", "Michelangelo's David; book ahead."),
     ("Basilica of San Lorenzo", "The Medici family church."),
     ("Pitti Palace", "Across the river, with the Boboli Gardens behind."),
     ("Boboli Gardens", "Terraced Renaissance gardens."),
     ("Piazzale Michelangelo", "The classic sunset view over the city.")]),
  ],
  tips=["Book the Uffizi, the Accademia and the dome climb in advance.", "Florence is walkable; you won't need transport inside the centre."]),

 dict(slug='venice', city='Venice', country='Italy', days=2,
  intro="Two days in Venice covers the big sights around St Mark's, the Rialto and a vaporetto ride on the Grand Canal, with time to get lost in between.",
  plan=[
   ("St Mark's and the Rialto", [
     ("St Mark's Basilica", "Byzantine mosaics; booking avoids the line."),
     ("Doge's Palace", "Includes the Bridge of Sighs and the prisons."),
     ("St Mark's Campanile", "The bell tower view over the lagoon."),
     ("Rialto Bridge", "The oldest bridge across the Grand Canal."),
     ("Rialto Market", "Fish and produce market, mornings only.")]),
   ("Dorsoduro and the Grand Canal", [
     ("Gallerie dell'Accademia", "Venetian painting from Bellini to Titian."),
     ("Peggy Guggenheim Collection", "Modern art on the Grand Canal."),
     ("Santa Maria della Salute", "The domed church at the canal's mouth."),
     ("Grand Canal by vaporetto", "Line 1 runs the length of the canal.")]),
  ],
  tips=["Day visitors pay an access fee on set dates; check the city's rules before you go.", "Stay overnight if you can: mornings and evenings are much quieter."]),

 dict(slug='prague', city='Prague', country='Czech Republic', days=3,
  intro="Prague's sights sit on both banks of the Vltava. Spend one day at the castle, one in the Old Town and one in the Jewish Quarter and Vyšehrad.",
  plan=[
   ("Prague Castle and Malá Strana", [
     ("Prague Castle", "A large complex; allow half a day."),
     ("St. Vitus Cathedral", "Inside the castle grounds."),
     ("Golden Lane", "Tiny houses built into the castle walls."),
     ("Charles Bridge", "Cross it early morning before the crowds.")]),
   ("Old Town", [
     ("Old Town Square", "The heart of the old city."),
     ("Prague astronomical clock", "It performs on the hour."),
     ("Church of Our Lady before Týn", "The twin-towered church on the square."),
     ("Municipal House", "Art Nouveau concert hall and café.")]),
   ("Josefov and Vyšehrad", [
     ("Jewish Quarter", "Synagogues and the Old Jewish Cemetery on one ticket."),
     ("Spanish Synagogue", "Moorish-style interior."),
     ("Dancing House", "Modern landmark on the river."),
     ("Vyšehrad", "Fortress with views back up the Vltava.")]),
  ],
  tips=["Use trams for longer hops; the castle is uphill.", "Check exchange rates and fees before changing money."]),

 dict(slug='istanbul', city='Istanbul', country='Türkiye', days=3,
  intro="Istanbul spans two continents. This plan spends two days in the historic peninsula and one across the Golden Horn and on the Bosphorus.",
  plan=[
   ("Sultanahmet", [
     ("Hagia Sophia", "A mosque again since 2020; visitors follow prayer-time rules."),
     ("Blue Mosque", "Closed to visitors during prayers; cover shoulders and knees."),
     ("Basilica Cistern", "Byzantine underground reservoir."),
     ("Topkapı Palace", "Ottoman palace; the Harem is a separate ticket.")]),
   ("Bazaars and mosques", [
     ("Grand Bazaar", "One of the oldest covered markets in the world."),
     ("Süleymaniye Mosque", "Sinan's masterpiece above the Golden Horn."),
     ("Spice Bazaar", "Near the Galata Bridge."),
     ("Galata Bridge", "Walk across to Karaköy.")]),
   ("Beyoğlu and the Bosphorus", [
     ("Galata Tower", "A view over the old city."),
     ("İstiklal Avenue", "Pedestrian street up to Taksim."),
     ("Dolmabahçe Palace", "19th-century palace on the water."),
     ("Bosphorus cruise", "Public ferries are a cheap way to see the strait.")]),
  ],
  tips=["Mosques expect modest dress; women cover their hair inside.", "Get an Istanbulkart for trams, ferries and the metro."]),

 dict(slug='tokyo', city='Tokyo', country='Japan', days=3,
  intro="Tokyo is a cluster of neighbourhoods. Three days works best when each day covers two or three that sit close together on the train map.",
  plan=[
   ("Asakusa and Ueno", [
     ("Sensō-ji", "Tokyo's oldest temple; go early."),
     ("Nakamise-dōri", "Shopping street leading to the temple."),
     ("Ueno Park", "Museums, a pond and cherry trees in spring."),
     ("Tokyo National Museum", "Japanese art and archaeology."),
     ("Tokyo Skytree", "Across the river; evening views.")]),
   ("Shibuya and Harajuku", [
     ("Meiji Shrine", "Forested shrine next to Harajuku."),
     ("Takeshita Street", "Youth fashion and snacks."),
     ("Omotesandō", "Tree-lined avenue of design shops."),
     ("Shibuya Crossing", "See it from street level and from above."),
     ("Shinjuku Gyoen", "Large garden, quiet after Shibuya.")]),
   ("Central Tokyo", [
     ("Tsukiji Outer Market", "Breakfast of fresh seafood."),
     ("Imperial Palace East Gardens", "Free, with the old castle walls."),
     ("Ginza", "Department stores and galleries."),
     ("Shinjuku", "Night views and small bars in Golden Gai.")]),
  ],
  tips=["A prepaid IC card (Suica or Pasmo) works on almost all trains and buses.", "Many places are cash-light now, but carry some yen for small shops and shrines."]),

 dict(slug='new-york', city='New York', country='United States', days=3,
  intro="Three days in New York covers Lower Manhattan, Midtown and Central Park with its museums, using the subway to jump between them.",
  plan=[
   ("Lower Manhattan", [
     ("Statue of Liberty", "Ferries leave from Battery Park; book ahead."),
     ("9/11 Memorial & Museum", "The memorial pools are free."),
     ("Wall Street", "The Financial District's old streets."),
     ("Brooklyn Bridge", "Walk across towards Brooklyn for the skyline view.")]),
   ("Midtown", [
     ("Grand Central Terminal", "Look up at the main concourse ceiling."),
     ("Rockefeller Center", "Top of the Rock has a view of the Empire State Building."),
     ("Times Square", "Best seen after dark."),
     ("Empire State Building", "Go late for city lights."),
     ("High Line", "Elevated park on the West Side.")]),
   ("Central Park and museums", [
     ("Metropolitan Museum of Art", "Choose a few galleries; it's huge."),
     ("Central Park", "Walk from the Met past the Bethesda Fountain."),
     ("American Museum of Natural History", "On the park's west side."),
     ("Museum of Modern Art", "Back in Midtown for the afternoon.")]),
  ],
  tips=["Pay for the subway by tapping a contactless card or phone (OMNY).", "Book Statue of Liberty ferries early if you want pedestal or crown access."]),
]
