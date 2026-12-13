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

 dict(slug='vancouver', city='Vancouver', country='Canada', days=3,
  intro="Vancouver is a city of water, mountains and neighbourhoods that are easy to link on foot or by SkyTrain and SeaBus. Give one day to Stanley Park and downtown, one to Granville Island and Kitsilano, and one to the North Shore.",
  plan=[
   ("Stanley Park and downtown", [
     ("Stanley Park", "Walk or cycle part of the Seawall; the full loop is about 10 km."),
     ("Vancouver Aquarium", "Inside Stanley Park, good on a rainy morning."),
     ("Gastown", "Cobbled streets, the steam clock and the city's oldest blocks."),
     ("Canada Place", "Harbour views of the mountains and the seaplanes.")]),
   ("Granville Island and Kitsilano", [
     ("Granville Island Public Market", "Arrive hungry; take the small False Creek ferry from downtown."),
     ("Kitsilano Beach", "Sand, views of the North Shore mountains and a long waterfront path."),
     ("Museum of Vancouver", "City history in Vanier Park, next to the planetarium."),
     ("Vanier Park", "A grassy point with views of downtown at sunset.")]),
   ("The North Shore", [
     ("Lonsdale Quay", "Take the SeaBus across the harbour; the market is at the terminal."),
     ("Capilano Suspension Bridge Park", "The famous bridge plus treetop walks; a free shuttle runs from downtown."),
     ("Grouse Mountain", "A gondola to city views; the Grouse Grind trail is a steep alternative in summer.")]),
  ],
  tips=["Tap a contactless card or phone to pay on SkyTrain, buses and the SeaBus.", "Bring a rain layer outside summer; showers come and go quickly."]),

 dict(slug='toronto', city='Toronto', country='Canada', days=3,
  intro="Toronto's sights cluster around the waterfront, downtown and a ring of distinct neighbourhoods. This plan pairs the CN Tower and harbour, then museums and markets, then the islands and the west end.",
  plan=[
   ("The waterfront and downtown", [
     ("CN Tower", "Go on a clear day; the glass floor is on the main observation level."),
     ("Ripley's Aquarium of Canada", "At the foot of the tower."),
     ("Harbourfront Centre", "Lakeside walks, galleries and events."),
     ("St. Lawrence Market", "One of the city's best food halls; closed Sundays and Mondays.")]),
   ("Museums and neighbourhoods", [
     ("Royal Ontario Museum", "Natural history and world cultures in one building."),
     ("Art Gallery of Ontario", "Canadian art and a striking Frank Gehry staircase."),
     ("Kensington Market", "Vintage shops, cafés and street food."),
     ("Chinatown", "Spadina Avenue, next to Kensington.")]),
   ("The islands and the west end", [
     ("Toronto Islands", "Ferries leave from Jack Layton Ferry Terminal; Ward's Island is the quietest."),
     ("Distillery District", "Pedestrian streets of restored Victorian industrial buildings."),
     ("Casa Loma", "A castle-style mansion with gardens, north of downtown.")]),
  ],
  tips=["Pay on the TTC by tapping a contactless card, phone or PRESTO card.", "Island ferries can have long lines on summer weekends; go in the morning."]),

 dict(slug='montreal', city='Montreal', country='Canada', days=3,
  intro="Montreal mixes a historic port, a downtown under a mountain and lively plateau neighbourhoods. Spend a day in Old Montreal, a day on Mount Royal and the Plateau, and a day at the markets and the Olympic Park.",
  plan=[
   ("Old Montreal", [
     ("Notre-Dame Basilica", "The deep blue interior is the highlight; tickets are timed."),
     ("Place Jacques-Cartier", "The lively square at the heart of the old town."),
     ("Old Port of Montreal", "Waterfront promenade along the St. Lawrence."),
     ("Pointe-à-Callière", "The city's archaeology museum, built on its founding site.")]),
   ("Mount Royal and the Plateau", [
     ("Mount Royal Park", "Walk up to the Kondiaronk Belvedere for the classic skyline view."),
     ("Saint Joseph's Oratory", "A huge domed basilica on the mountain's west side."),
     ("Plateau Mont-Royal", "Colourful houses with outdoor staircases and many cafés."),
     ("Mile End", "Known for its bagel bakeries.")]),
   ("Markets and the east end", [
     ("Jean-Talon Market", "One of North America's largest open-air markets."),
     ("Montreal Botanical Garden", "Large themed gardens, including Chinese and Japanese ones."),
     ("Olympic Stadium", "Its inclined tower is the tallest leaning tower in the world.")]),
  ],
  tips=["The Metro links the old town, downtown and the east end quickly.", "Most people speak French and English; a 'bonjour' first is appreciated."]),

 dict(slug='san-francisco', city='San Francisco', country='United States', days=3,
  intro="San Francisco is compact but hilly, so grouping sights by area saves a lot of climbing. This plan covers the waterfront and Alcatraz, Golden Gate Park and the bridge, then the downtown neighbourhoods.",
  plan=[
   ("The waterfront", [
     ("Ferry Building", "Food stalls and a Saturday farmers market on the Embarcadero."),
     ("Alcatraz Island", "Ferries leave from Pier 33; book well ahead."),
     ("Fisherman's Wharf", "Sea lions at Pier 39 and harbour views."),
     ("Ghirardelli Square", "A short walk west along the bay.")]),
   ("Golden Gate Park and the bridge", [
     ("Golden Gate Bridge", "Walk or cycle onto it from the Presidio side."),
     ("Palace of Fine Arts", "A classical rotunda by a lagoon, near the bridge."),
     ("Golden Gate Park", "The California Academy of Sciences and the Japanese Tea Garden are inside."),
     ("Painted Ladies", "The Victorian houses facing Alamo Square park.")]),
   ("Downtown neighbourhoods", [
     ("Chinatown", "Enter through the Dragon Gate on Grant Avenue."),
     ("North Beach", "Italian cafés and City Lights bookstore."),
     ("Coit Tower", "On Telegraph Hill, with views over the bay."),
     ("Lombard Street", "The famous zigzag block on Russian Hill.")]),
  ],
  tips=["Cable cars are slow but fun; ride the Powell-Hyde line for the views.", "Pack layers: fog and wind make it cool even in summer."]),

 dict(slug='los-angeles', city='Los Angeles', country='United States', days=3,
  intro="Los Angeles is spread out, so the trick is one area per day. This plan covers Hollywood and Griffith Park, the beaches at Santa Monica and Venice, and downtown's museums.",
  plan=[
   ("Hollywood and Griffith Park", [
     ("Griffith Observatory", "Views of the Hollywood Sign and the city; free entry to the building."),
     ("Hollywood Walk of Fame", "Along Hollywood Boulevard."),
     ("TCL Chinese Theatre", "Handprints and footprints in the forecourt."),
     ("Hollywood Bowl", "Outdoor amphitheatre in the hills.")]),
   ("The beaches", [
     ("Getty Center", "Art, gardens and views; the building is free, parking is paid."),
     ("Santa Monica Pier", "The end of Route 66 and a small amusement park."),
     ("Venice Beach Boardwalk", "Street performers and the skate park."),
     ("Venice Canals", "Quiet canals a few blocks inland.")]),
   ("Downtown", [
     ("The Broad", "Contemporary art; free general admission with timed reservations."),
     ("Walt Disney Concert Hall", "Frank Gehry's steel building next to The Broad."),
     ("Grand Central Market", "A historic food hall."),
     ("Olvera Street", "The oldest part of Los Angeles, near Union Station.")]),
  ],
  tips=["Expect traffic; plan each day around one part of the city.", "Metro rail links downtown, Hollywood and Santa Monica."]),

 dict(slug='chicago', city='Chicago', country='United States', days=3,
  intro="Chicago's sights sit along the lakefront and the river, with architecture everywhere in between. This plan covers the Loop and Millennium Park, the museums by the lake, and the North Side.",
  plan=[
   ("The Loop and the river", [
     ("Millennium Park", "Cloud Gate ('The Bean') and the Crown Fountain."),
     ("Art Institute of Chicago", "One of the country's great art museums, next to the park."),
     ("Chicago Riverwalk", "A path along the river through downtown."),
     ("Chicago Architecture Center", "Starting point for the popular river architecture cruises.")]),
   ("The Museum Campus", [
     ("Field Museum", "Natural history, home of the T. rex named SUE."),
     ("Shedd Aquarium", "Next to the Field Museum on the lakefront."),
     ("Adler Planetarium", "At the end of the peninsula, with skyline views."),
     ("Willis Tower Skydeck", "Glass ledges 103 floors up.")]),
   ("The North Side", [
     ("Navy Pier", "Lakefront pier with a Ferris wheel and boat tours."),
     ("Magnificent Mile", "Shopping along North Michigan Avenue."),
     ("Lincoln Park Zoo", "A free zoo in a lakefront park."),
     ("Wrigley Field", "The Cubs' historic ballpark.")]),
  ],
  tips=["Take an architecture boat tour on the river; it's the best introduction to the city.", "Ventra cards or contactless payment work on the 'L' trains and buses."]),

 dict(slug='madrid', city='Madrid', country='Spain', days=3,
  intro="Madrid packs world-class art, grand squares and late-night food into a walkable centre. This plan covers the Golden Triangle of museums, the royal quarter and the old town, then Retiro Park and the city's markets.",
  plan=[
   ("The museums", [
     ("Prado Museum", "Velázquez, Goya and El Greco; pick a few rooms rather than all of it."),
     ("Thyssen-Bornemisza Museum", "A broad private collection across the boulevard."),
     ("Reina Sofía Museum", "Modern art and Picasso's Guernica."),
     ("Barrio de las Letras", "Literary quarter with tapas bars, near the museums.")]),
   ("The royal quarter and old town", [
     ("Royal Palace of Madrid", "Book a timed entry; the armoury is a highlight."),
     ("Almudena Cathedral", "Next to the palace."),
     ("Plaza Mayor", "The arcaded main square."),
     ("Mercado de San Miguel", "An iron-and-glass market hall for tapas."),
     ("Puerta del Sol", "The city's central square and kilometre zero.")]),
   ("Retiro and the markets", [
     ("Retiro Park", "Row a boat on the lake and see the Crystal Palace."),
     ("Puerta de Alcalá", "A neoclassical gate at the park's corner."),
     ("Gran Vía", "Madrid's grand avenue of theatres and shops."),
     ("Temple of Debod", "An ancient Egyptian temple, best at sunset.")]),
  ],
  tips=["Lunch and dinner are late in Spain; many restaurants open for dinner around 8:30–9 pm.", "The major museums have free entry periods in the evening on most days."]),

 dict(slug='vienna', city='Vienna', country='Austria', days=3,
  intro="Vienna's imperial sights sit inside and around the Ringstrasse, with Schönbrunn a short metro ride away. This plan covers the old town, the Hofburg and museums, then Schönbrunn and the Belvedere.",
  plan=[
   ("The old town", [
     ("St. Stephen's Cathedral", "Climb the south tower or take the lift up the north tower."),
     ("Graben", "Elegant pedestrian street in the centre."),
     ("Vienna State Opera", "Guided tours run when there is no performance."),
     ("Albertina", "Prints, drawings and modern art by the opera.")]),
   ("The Hofburg and museums", [
     ("Hofburg Palace", "The imperial apartments and the Sisi Museum."),
     ("Spanish Riding School", "Morning exercise sessions are a cheaper way to see the horses."),
     ("Kunsthistorisches Museum", "Old masters, including a large Bruegel collection."),
     ("MuseumsQuartier", "Modern art museums and courtyards.")]),
   ("Schönbrunn and the Belvedere", [
     ("Schönbrunn Palace", "Take the U4 to Schönbrunn; book a timed palace tour."),
     ("Schönbrunn Gardens", "Walk up to the Gloriette for the view."),
     ("Belvedere Palace", "Klimt's The Kiss is in the Upper Belvedere."),
     ("Naschmarkt", "Vienna's best-known market, for an early dinner.")]),
  ],
  tips=["A Vienna City Card or a 72-hour transit pass covers the U-Bahn, trams and buses.", "Leave time for a coffee house; it's part of the city's culture."]),

 dict(slug='berlin', city='Berlin', country='Germany', days=3,
  intro="Berlin's history is spread across several centres, so this plan groups the government quarter and Mitte, Museum Island, and the Wall and Kreuzberg.",
  plan=[
   ("Mitte and the government quarter", [
     ("Brandenburg Gate", "The city's symbol at the end of Unter den Linden."),
     ("Reichstag Building", "Free dome visits with advance registration."),
     ("Memorial to the Murdered Jews of Europe", "Just south of the gate."),
     ("Gendarmenmarkt", "A square framed by two churches and the concert hall.")]),
   ("Museum Island", [
     ("Bode Museum", "Sculpture and Byzantine art at the tip of the island; the Pergamon Museum is closed for renovation."),
     ("Neues Museum", "Home of the bust of Nefertiti."),
     ("Berlin Cathedral", "Climb to the dome walkway for the view."),
     ("Hackescher Markt", "Courtyards, shops and restaurants nearby.")]),
   ("The Wall and Kreuzberg", [
     ("Berlin Wall Memorial", "A preserved stretch with a watchtower on Bernauer Strasse."),
     ("East Side Gallery", "The longest remaining section, covered in murals."),
     ("Checkpoint Charlie", "The former crossing, with a museum nearby."),
     ("Kreuzberg", "Food, bars and canal-side walks.")]),
  ],
  tips=["The U-Bahn and S-Bahn cover the city; validate paper tickets before boarding.", "Many museums close on Mondays."]),

 dict(slug='budapest', city='Budapest', country='Hungary', days=3,
  intro="Budapest is two cities divided by the Danube: hilly Buda and flat Pest. This plan spends a day in the Castle District, a day on the Pest side, and a day for the baths and City Park.",
  plan=[
   ("Buda and the Castle District", [
     ("Széchenyi Chain Bridge", "Walk across from Pest to the foot of Castle Hill."),
     ("Buda Castle", "Take the funicular or walk up through the gardens."),
     ("Matthias Church", "Colourful tiled roof in the castle quarter."),
     ("Fisherman's Bastion", "The best view of Parliament across the river.")]),
   ("The Pest side", [
     ("Hungarian Parliament Building", "Book a guided tour to see the interior."),
     ("Shoes on the Danube Bank", "A memorial on the river bank south of Parliament."),
     ("St. Stephen's Basilica", "Climb the dome for city views."),
     ("Great Market Hall", "Paprika, salami and lángos upstairs.")]),
   ("Baths and City Park", [
     ("Andrássy Avenue", "A grand boulevard lined with villas, from the centre to Heroes' Square."),
     ("Heroes' Square", "The monument at the entrance to City Park."),
     ("Széchenyi Thermal Bath", "Large outdoor pools open all year."),
     ("Vajdahunyad Castle", "A fairy-tale castle by the park's lake.")]),
  ],
  tips=["The M1 metro under Andrássy Avenue is one of the oldest in Europe.", "Bring a swimsuit and flip-flops for the baths."]),

 dict(slug='athens', city='Athens', country='Greece', days=2,
  intro="Two days is enough for ancient Athens if you start early: the Acropolis and its museum on day one, the agoras, Plaka and the hills on day two.",
  plan=[
   ("The Acropolis", [
     ("Acropolis of Athens", "Arrive at opening time or late afternoon to avoid heat and crowds."),
     ("Parthenon", "On the summit of the Acropolis."),
     ("Acropolis Museum", "Sculptures from the site, at the foot of the hill."),
     ("Areopagus Hill", "A rocky outcrop with views, popular at sunset.")]),
   ("The agoras and Plaka", [
     ("Ancient Agora of Athens", "The Temple of Hephaestus is one of the best preserved."),
     ("Roman Agora", "With the Tower of the Winds."),
     ("Plaka", "Old streets under the Acropolis."),
     ("Temple of Olympian Zeus", "Massive columns near Hadrian's Arch."),
     ("Lycabettus Hill", "Funicular or walk up for the highest view in the city.")]),
  ],
  tips=["A combined ticket covers the Acropolis and several other ancient sites.", "Summer afternoons are very hot; plan indoor museums for midday."]),

 dict(slug='kyoto', city='Kyoto', country='Japan', days=3,
  intro="Kyoto's temples are spread around the edges of the city, so this plan takes one area per day: Higashiyama in the east, Arashiyama in the west, and Fushimi Inari and the centre.",
  plan=[
   ("Higashiyama", [
     ("Kiyomizu-dera", "The wooden stage over the hillside; go early."),
     ("Sannenzaka", "Preserved lanes leading down from Kiyomizu-dera."),
     ("Yasaka Shrine", "At the eastern end of Gion."),
     ("Gion", "The geisha district; walk Hanamikoji Street in the evening.")]),
   ("Arashiyama", [
     ("Arashiyama Bamboo Grove", "Best right after sunrise."),
     ("Tenryū-ji", "A Zen temple with a famous garden next to the grove."),
     ("Togetsukyō Bridge", "Views of the river and hills."),
     ("Kinkaku-ji", "The Golden Pavilion, a bus ride north-east.")]),
   ("Fushimi Inari and the centre", [
     ("Fushimi Inari Taisha", "Thousands of torii gates; the full hike takes a few hours."),
     ("Nishiki Market", "Kyoto's covered food market."),
     ("Nijō Castle", "Listen for the 'nightingale floors' inside."),
     ("Pontochō", "A narrow alley of restaurants along the river.")]),
  ],
  tips=["Buses reach most temples, but trains are faster for Arashiyama and Fushimi Inari.", "Many temples close in the late afternoon; start early."]),
]
